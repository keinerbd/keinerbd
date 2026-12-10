/**
 * Validación de RUC / dígito verificador.
 *
 * IMPORTANTE: el algoritmo oficial del DV de la DGI NO está implementado a propósito.
 * Debe confirmarse la regla vigente con la DGI antes de activarlo. Mientras tanto
 * solo se valida el formato; `validarDV` devuelve `null` (= no verificado).
 */
export function formatoRucValido(ruc: string): boolean {
  return /^[A-Za-z0-9-]{3,30}$/.test(ruc.trim())
}

export function formatoDvValido(dv: string): boolean {
  return /^\d{1,2}$/.test(dv.trim())
}

/** `null` = algoritmo oficial pendiente de confirmar. */
export function validarDV(_ruc: string, _dv: string): boolean | null {
  return null
}
