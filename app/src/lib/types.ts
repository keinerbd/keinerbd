export type OrgRole = 'owner' | 'accountant' | 'viewer'
export type TipoId = 'ruc' | 'cedula' | 'pasaporte' | 'extranjero'

export interface Organization {
  id: string
  ruc: string
  dv: string
  razon_social: string
  tipo_persona: 'juridica' | 'natural'
  moneda: string
}

export interface Membership {
  org_id: string
  role: OrgRole
  organizations: Organization
}

export interface FiscalYear {
  id: string
  org_id: string
  anio: number
  estado: 'abierto' | 'validado' | 'presentado' | 'cerrado'
  fecha_limite: string | null
}

export interface ThirdParty {
  id: string
  org_id: string
  tipo_id: TipoId
  identificacion: string
  dv: string | null
  nombre: string
  residente: boolean
  pais: string | null
  email: string | null
}
