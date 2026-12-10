import { NavLink, Outlet } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useOrg } from '../contexts/OrgContext'
import { Select, Button } from './ui'

const links = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/anios', label: 'Años fiscales' },
  { to: '/terceros', label: 'Terceros' },
]

export default function Layout() {
  const { memberships, org, setOrgId, years, year, setYearId, role } = useOrg()
  return (
    <div className="min-h-screen md:grid md:grid-cols-[16rem_1fr]">
      <aside className="bg-slate-900 text-slate-100 p-4 flex flex-col gap-4">
        <h1 className="text-lg font-semibold">Informe Anual DGI</h1>
        <div>
          <label htmlFor="org-sel" className="text-xs uppercase tracking-wide text-slate-300">Contribuyente</label>
          <Select id="org-sel" className="w-full text-slate-900" value={org?.id ?? ''} onChange={(e) => setOrgId(e.target.value)}>
            {memberships.map((m) => (
              <option key={m.org_id} value={m.org_id}>{m.organizations.razon_social}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="yr-sel" className="text-xs uppercase tracking-wide text-slate-300">Año fiscal</label>
          <Select id="yr-sel" className="w-full text-slate-900" value={year?.id ?? ''} onChange={(e) => setYearId(e.target.value)}>
            {years.length === 0 && <option value="">Sin años</option>}
            {years.map((y) => (
              <option key={y.id} value={y.id}>{y.anio} ({y.estado})</option>
            ))}
          </Select>
        </div>
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) => `rounded px-3 py-3 ${isActive ? 'bg-blue-700' : 'hover:bg-slate-800'}`}
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto text-xs text-slate-300">
          Rol: {role}
          <Button variant="secondary" className="w-full mt-2" onClick={() => supabase.auth.signOut()}>
            Cerrar sesión
          </Button>
        </div>
      </aside>
      <main className="p-6 max-w-5xl w-full">
        <Outlet />
      </main>
    </div>
  )
}
