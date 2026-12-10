# Spec: App web para registro de información y generación del informe anual ante la DGI (Panamá)

> Documento de instrucciones para el agente de desarrollo.
> Stack: **Supabase** (Postgres + Auth + Storage + RLS) y **Cloudflare Pages** (frontend + Pages Functions).
> Idioma de la UI y del código de negocio: **español**. Moneda: **USD (PAB, 1:1)**.

## 0. Advertencias y supuestos (leer primero)

- Los formularios, anexos, casillas, plantillas y plazos de la DGI **cambian por resolución**. No hardcodear: todo el mapeo casilla↔cuenta y el layout del archivo de exportación debe ser **configurable en base de datos** (tablas `report_templates`, `report_fields`).
- Las plantillas de ejemplo que se mencionan (Formulario 110 renta jurídica, Formulario 106 renta natural, anexo de retenciones/pagos a terceros, anexo de compras/ventas con ITBMS) son **supuestos de partida**. El usuario debe confirmar el informe exacto y su plantilla vigente en e-Tax 2.0 / DGI antes de cerrar la fase 3.
- Este sistema **prepara y valida** la información y genera el archivo; **no presenta nada directamente ante la DGI** (la carga a e-Tax 2.0 la hace el usuario).
- Nunca inventar valores fiscales. Si falta un dato requerido, bloquear la generación y mostrar el error.

## 1. Objetivo

Permitir a un contribuyente (o a un contador con varios clientes) :
1. Registrar y/o importar la información fiscal del año (terceros, facturas, retenciones, pagos, ajustes fiscales).
2. Validar la consistencia (RUC/DV, cuadres, duplicados).
3. Generar el informe anual en el formato de carga de la DGI (Excel/CSV/XML según plantilla) y un PDF de revisión.
4. Congelar y auditar lo presentado.

## 2. Arquitectura

```
Cloudflare Pages (SPA)  ──►  Supabase (Auth, Postgres+RLS, Storage)
        │                         ▲
        └─ Pages Functions ───────┘   (solo para tareas que requieran service_role:
                                       importaciones masivas, generación de archivos)
```

- **Frontend:** React + Vite + TypeScript, React Router, TanStack Query, Tailwind + shadcn/ui, React Hook Form + Zod.
- **Backend:** Supabase (sin servidor propio). Lógica pesada en **Postgres functions (RPC)** y/o **Cloudflare Pages Functions** (`/functions/api/*`).
- **Archivos:** Supabase Storage (buckets privados `imports`, `exports`, `snapshots`).
- **Excel/CSV/PDF:** librerías en cliente o en Pages Function (`exceljs`/`xlsx`, `papaparse`, `pdf-lib` o `@react-pdf/renderer`). Evitar dependencias que requieran APIs de Node no soportadas en Workers.
- **Variables de entorno (Cloudflare Pages):**
  - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (públicas).
  - `SUPABASE_SERVICE_ROLE_KEY` **solo** como secret de Pages Functions, jamás en el bundle del cliente.
- **Despliegue:** repo Git → Cloudflare Pages (build `npm run build`, output `dist`). Archivo `public/_redirects` con `/* /index.html 200` para el SPA.
- **Migraciones:** carpeta `supabase/migrations/` versionada con Supabase CLI.

## 3. Multi-tenant y seguridad

- Modelo: `organizations` (contribuyente/cliente) y `memberships` (usuario ↔ organización con rol).
- Roles: `owner`, `accountant` (edita), `viewer` (solo lectura).
- **RLS obligatorio en todas las tablas**; toda tabla de negocio lleva `org_id` y su política verifica membresía vía `auth.uid()`.
- Auth: email + contraseña de Supabase, con MFA opcional.
- Datos sensibles (RUC, identificaciones): nunca en logs; Storage con URLs firmadas de corta duración.
- Auditoría: tabla `audit_log` alimentada por triggers en tablas clave.

## 4. Modelo de datos (Postgres)

Todas las tablas: `id uuid pk default gen_random_uuid()`, `org_id uuid not null`, `created_at`, `created_by`, `updated_at`.

| Tabla | Campos principales |
|---|---|
| `organizations` | `ruc`, `dv`, `razon_social`, `tipo_persona` (juridica/natural), `moneda` default `USD` |
| `memberships` | `user_id`, `org_id`, `role` |
| `fiscal_years` | `org_id`, `anio`, `estado` (abierto/validado/presentado/cerrado), `fecha_limite` |
| `third_parties` | `tipo_id` (RUC, cédula, pasaporte, extranjero), `identificacion`, `dv`, `nombre`, `residente bool`, `pais`, `email` |
| `chart_accounts` | `codigo`, `nombre`, `tipo`, `deducible bool` |
| `documents` | `fiscal_year_id`, `tipo` (compra/venta/nota_credito/nota_debito), `fecha`, `numero`, `third_party_id`, `base_gravada`, `base_exenta`, `itbms`, `total`, `cufe` (nullable), `origen` (manual/import) |
| `withholdings` | `fiscal_year_id`, `fecha`, `third_party_id`, `concepto`, `base`, `tasa`, `monto_retenido`, `tipo` (ISR/ITBMS) |
| `payments_third_parties` | `fiscal_year_id`, `third_party_id`, `concepto`, `monto_pagado`, `residente bool` |
| `tax_adjustments` | `fiscal_year_id`, `concepto`, `tipo` (suma/resta), `monto`, `nota` — conciliación contable→fiscal |
| `trial_balance` | `fiscal_year_id`, `account_id`, `saldo_deudor`, `saldo_acreedor` |
| `report_templates` | `codigo` (ej. `FORM_110`, `ANEXO_RETENCIONES`), `nombre`, `version`, `vigente_desde`, `formato_salida` (xlsx/csv/xml), `config jsonb` |
| `report_fields` | `template_id`, `casilla`, `etiqueta`, `tipo_calculo` (`sum_accounts`/`sum_documents`/`formula`/`manual`), `expresion jsonb`, `orden` |
| `report_runs` | `fiscal_year_id`, `template_id`, `estado` (borrador/validado/presentado), `resultado jsonb`, `archivo_path`, `hash_sha256`, `generado_por`, `generado_en` |
| `import_jobs` | `tipo`, `archivo_path`, `estado`, `filas_total`, `filas_error`, `errores jsonb` |
| `audit_log` | `tabla`, `registro_id`, `accion`, `antes jsonb`, `despues jsonb`, `user_id`, `fecha` |

Índices: `(org_id, fiscal_year_id)` en tablas de movimientos; único `(org_id, tipo_id, identificacion)` en `third_parties`; único `(org_id, tipo, numero, third_party_id)` en `documents` para evitar duplicados.

## 5. Módulos funcionales

1. **Onboarding / organización:** crear contribuyente, invitar usuarios, abrir año fiscal.
2. **Terceros:** CRUD + importación; validación de RUC/DV (ver §6).
3. **Documentos (compras/ventas):** CRUD, filtros, totales; importación masiva CSV/Excel con plantilla descargable.
4. **Retenciones y pagos a terceros:** CRUD + importación.
5. **Balance de comprobación + conciliación fiscal:** cargar saldos por cuenta, registrar ajustes fiscales.
6. **Constructor de informe:** elegir plantilla, previsualizar casillas calculadas, editar casillas `manual`, ver trazabilidad (de qué registros sale cada valor).
7. **Validaciones:** panel con errores (bloqueantes) y advertencias, con enlace al registro origen.
8. **Generación y exportación:** archivo en el formato de la plantilla + PDF de revisión; botón "Marcar como presentado" que congela el `report_run` (snapshot inmutable + hash).
9. **Auditoría:** vista del `audit_log` filtrable.
10. **Dashboard:** estado del año fiscal, % de validaciones OK, totales (ventas, compras, ITBMS, retenciones).

## 6. Validaciones mínimas

**Bloqueantes** (impiden generar):
- Tercero sin identificación, o RUC con DV inválido (el algoritmo de DV debe quedar aislado en una función `validarDV()` con pruebas unitarias; **no asumirlo de memoria**: pedir al usuario la regla oficial vigente).
- Totales de documento: `base_gravada + base_exenta + itbms = total` (tolerancia ±0.01).
- Documentos duplicados.
- Fechas fuera del año fiscal.
- Saldos del balance: suma deudor ≠ suma acreedor.
- Casillas requeridas de la plantilla sin valor.

**Advertencias:**
- ITBMS del detalle vs. total declarado con diferencia > umbral.
- Pagos a no residentes sin retención registrada.
- Terceros sin movimiento en el año.
- Variación inusual vs. año anterior (> X %, configurable).

## 7. Importación de datos

- Plantillas descargables (xlsx/csv) por tipo (terceros, documentos, retenciones, pagos, balance).
- Flujo: subir a Storage → crear `import_jobs` → validar fila a fila → mostrar vista previa con errores → confirmar → insertar en lote.
- Idempotencia: reimportar el mismo archivo no debe duplicar (usar claves únicas y `on conflict`).
- Límite de tamaño y procesamiento por lotes (p. ej. 1.000 filas) para respetar los límites de Workers.

## 8. Generación del informe

- Motor de cálculo en una función pura `calcularInforme(template, datos) -> { casillas, trazas }`, testeable sin UI.
- Tipos de cálculo por casilla: suma de cuentas (por rango/prefijo), suma de documentos (con filtros), fórmula entre casillas, manual.
- Exportadores por formato: `toXlsx`, `toCsv`, `toXml`, cada uno recibiendo el layout de `report_templates.config`.
- Guardar siempre en `report_runs` el `resultado` y el archivo; al marcar presentado, calcular `hash_sha256` y bloquear edición de datos del año (salvo reabrir con rol `owner` y registro en auditoría).

## 9. UX / pantallas

- Layout con sidebar: Dashboard, Terceros, Documentos, Retenciones, Pagos, Balance, Ajustes fiscales, Informes, Importaciones, Auditoría, Configuración.
- Tablas con búsqueda, filtros, paginación del lado del servidor y exportación a CSV.
- Selector de organización y de año fiscal siempre visible.
- Formularios con validación inmediata y mensajes en español.
- Responsive y accesible (teclado, contraste).

## 10. Plan de entrega por fases

1. **Base:** proyecto Vite+TS, Supabase (migraciones, RLS, Auth), multi-tenant, CRUD de terceros y año fiscal, despliegue en Cloudflare Pages.
2. **Datos:** documentos, retenciones, pagos, balance, importaciones con validación.
3. **Informe:** motor de plantillas + **un** informe de punta a punta (el que confirme el usuario), validaciones, exportación y PDF.
4. **Control:** snapshot/presentado, auditoría, dashboard.
5. **Ampliación:** más plantillas, comparativo entre años, roles avanzados.

## 11. Criterios de aceptación

- RLS probado: un usuario de la organización A no puede leer ni escribir datos de B (pruebas automatizadas).
- Importar un archivo de 10.000 filas termina sin timeout y reporta errores por fila.
- El informe generado cuadra con el balance y con el detalle de documentos (pruebas con datos de ejemplo).
- Un informe marcado como presentado no se puede alterar y su hash coincide con el archivo guardado.
- Ningún secret (`service_role`) aparece en el bundle del cliente.
- Build y despliegue reproducibles desde Git en Cloudflare Pages.

## 12. Preguntas abiertas para el usuario (el agente debe pedirlas antes de la fase 3)

1. ¿Qué informe/formulario/anexo exacto de la DGI se presenta y cuál es la plantilla vigente (adjuntar ejemplo)?
2. ¿Persona jurídica o natural? ¿Un contribuyente o varios clientes?
3. ¿De dónde vienen los datos hoy (ERP, Excel, otro)? ¿Se necesita integración directa?
4. Regla oficial vigente para el dígito verificador del RUC.
5. ¿Quién firma o presenta, y se requiere algún flujo de aprobación interna?
