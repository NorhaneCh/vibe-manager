import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { LogoMark } from './components/Logo'
import { ProjectLayout } from './components/ProjectLayout'
import { useAuth } from './lib/auth'
import { Architecture } from './pages/Architecture'
import { Besoins } from './pages/Besoins'
import { BesoinsCompare } from './pages/BesoinsCompare'
import { ConfigureImport } from './pages/ConfigureImport'
import { Coverage } from './pages/Coverage'
import { ImportRepo } from './pages/ImportRepo'
import { AuthCallback, Login } from './pages/Login'
import { Projects } from './pages/Projects'
import { Settings } from './pages/Settings'

function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LogoMark size={48} className="animate-pulse" />
      </div>
    )
  if (!user) return <Navigate to="/connexion" replace state={{ from: location }} />
  return <Outlet />
}

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-center">
      <LogoMark size={56} />
      <h1 className="text-xl font-bold">Page introuvable</h1>
      <a href="/" className="text-sm text-primary hover:underline">
        Retour aux projets
      </a>
    </div>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<Projects />} />
        <Route path="/projets/nouveau" element={<ImportRepo />} />
        <Route path="/projets/nouveau/configurer" element={<ConfigureImport />} />
        <Route path="/projets/:projectId" element={<ProjectLayout />}>
          <Route index element={<Navigate to="besoins" replace />} />
          <Route path="besoins" element={<Besoins />} />
          <Route path="besoins/comparer" element={<BesoinsCompare />} />
          <Route path="architecture" element={<Architecture />} />
          <Route path="coverage" element={<Coverage />} />
          <Route path="reglages" element={<Settings />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
