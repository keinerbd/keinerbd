import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { FiscalYear, Membership, Organization, OrgRole } from '../lib/types'
import { useAuth } from './AuthContext'

interface OrgState {
  loading: boolean
  memberships: Membership[]
  org: Organization | null
  role: OrgRole | null
  canEdit: boolean
  setOrgId: (id: string) => void
  years: FiscalYear[]
  year: FiscalYear | null
  setYearId: (id: string) => void
}

const OrgContext = createContext<OrgState | null>(null)

export function OrgProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id
  const [orgId, setOrgId] = useState<string | null>(() => localStorage.getItem('orgId'))
  const [yearId, setYearId] = useState<string | null>(null)

  const mem = useQuery({
    queryKey: ['memberships', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('memberships')
        .select('org_id, role, organizations(id, ruc, dv, razon_social, tipo_persona, moneda)')
        .eq('user_id', uid!)
      if (error) throw error
      return (data ?? []) as unknown as Membership[]
    },
  })

  const memberships = mem.data ?? []
  const current = memberships.find((m) => m.org_id === orgId) ?? memberships[0] ?? null
  const currentOrgId = current?.org_id ?? null

  useEffect(() => {
    if (currentOrgId) localStorage.setItem('orgId', currentOrgId)
  }, [currentOrgId])

  const yrs = useQuery({
    queryKey: ['fiscal_years', currentOrgId],
    enabled: !!currentOrgId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('fiscal_years')
        .select('*')
        .eq('org_id', currentOrgId!)
        .order('anio', { ascending: false })
      if (error) throw error
      return (data ?? []) as FiscalYear[]
    },
  })
  const years = yrs.data ?? []
  const year = years.find((y) => y.id === yearId) ?? years[0] ?? null

  const value = useMemo<OrgState>(
    () => ({
      loading: mem.isLoading || (!!currentOrgId && yrs.isLoading),
      memberships,
      org: current?.organizations ?? null,
      role: current?.role ?? null,
      canEdit: current?.role === 'owner' || current?.role === 'accountant',
      setOrgId,
      years,
      year,
      setYearId,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mem.data, mem.isLoading, yrs.data, yrs.isLoading, current, year],
  )

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>
}

export function useOrg() {
  const ctx = useContext(OrgContext)
  if (!ctx) throw new Error('useOrg fuera de OrgProvider')
  return ctx
}
