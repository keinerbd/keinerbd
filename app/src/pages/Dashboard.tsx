import { useOrg } from '../contexts/OrgContext'

export default function Dashboard() {
  const { org, year } = useOrg()
  return (
    <section aria-labelledby="dash-h">
      <h1 id="dash-h" className="text-2xl font-semibold mb-4">Dashboard</h1>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="rounded border border-slate-300 p-4">
          <dt className="text-sm text-slate-600">Contribuyente</dt>
          <dd className="font-medium">{org?.razon_social}</dd>
          <dd className="text-sm text-slate-600">RUC {org?.ruc}-{org?.dv}</dd>
        </div>
        <div className="rounded border border-slate-300 p-4">
          <dt className="text-sm text-slate-600">Año fiscal activo</dt>
          <dd className="font-medium">{year ? `${year.anio} — ${year.estado}` : 'Crea un año fiscal en "Años fiscales"'}</dd>
        </div>
      </dl>
    </section>
  )
}
