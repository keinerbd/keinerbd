import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { OrgProvider, useOrg } from './contexts/OrgContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import FiscalYears from './pages/FiscalYears'
import ThirdParties from './pages/ThirdParties'

function Gate() {
  const { loading, org } = useOrg()
  if (loading) return <p role="status" className="p-6">Cargando…</p>
  if (!org) return <Onboarding />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="anios" element={<FiscalYears />} />
        <Route path="terceros" element={<ThirdParties />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  const { session, loading } = useAuth()
  if (loading) return <p role="status" className="p-6">Cargando…</p>
  if (!session) return <Login />
  return (
    <OrgProvider>
      <Gate />
    </OrgProvider>
  )
}
