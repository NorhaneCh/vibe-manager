import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { LogIn } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { PROVIDER_LABEL, ProviderMark, ProviderTabs, type Provider } from '../components/BrandIcons'
import { ThemeToggle } from '../components/Header'
import { LogoMark } from '../components/Logo'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'

const ERREURS: Record<string, string> = {
  etat: 'La connexion a expiré. Réessayez.',
  github: 'GitHub a refusé la connexion.',
  gitlab: 'GitLab a refusé la connexion.',
}

export function Login() {
  const { user, login } = useAuth()
  const [params] = useSearchParams()
  const [provider, setProvider] = useState<Provider>('github')
  const [devLogin, setDevLogin] = useState('joran')
  const [error, setError] = useState<string | null>(ERREURS[params.get('erreur') ?? ''] ?? null)
  const config = useQuery({ queryKey: ['auth-config'], queryFn: api.authConfig, retry: false })
  if (user) return <Navigate to="/" replace />
  const enabled = config.data?.[provider] ?? false

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[780px] -translate-x-1/2 rounded-full bg-gradient-to-r from-[#22d3ee]/25 via-[#8b5cf6]/25 to-[#e040c8]/20 blur-3xl" />
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card relative w-full max-w-md p-8 text-center shadow-pop">
        <LogoMark size={64} className="mx-auto" />
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Se connecter</h1>
        <p className="mt-1.5 text-sm text-muted">
          à <span className="bg-gradient-to-r from-[#22b8e6] via-[#7c5cf6] to-[#d63fc4] bg-clip-text font-bold text-transparent">Vibe</span>{' '}
          <span className="font-bold">Manager</span> avec votre compte Git
        </p>

        <div className="mt-6">
          <ProviderTabs value={provider} onChange={setProvider} />
        </div>

        {error && (
          <div role="alert" className="mt-5 rounded-xl bg-orange-soft px-3 py-2 text-sm text-orange">
            {error}
            {params.get('detail') && <span className="mt-1 block font-mono text-xs">Cause : {params.get('detail')}</span>}
          </div>
        )}

        <a
          href={api.loginUrl(provider)}
          aria-disabled={!enabled}
          className="btn mt-6 w-full bg-[#1f2328] py-2.5 text-white hover:bg-black aria-disabled:pointer-events-none aria-disabled:opacity-50 dark:bg-white dark:text-[#1f2328] dark:hover:bg-slate-200"
        >
          <ProviderMark provider={provider} /> Continuer avec {PROVIDER_LABEL[provider]}
        </a>
        {config.data && !enabled && <p className="mt-2 text-xs text-muted">{PROVIDER_LABEL[provider]} OAuth n'est pas configuré sur l'API.</p>}
        {config.isError && <p className="mt-2 text-xs text-orange">L'API ne répond pas.</p>}

        {config.data?.dev_login && (
          <form
            className="mt-6 border-t border-line pt-5 text-left"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                login((await api.devLogin(devLogin)).token)
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Connexion impossible')
              }
            }}
          >
            <label className="label" htmlFor="dev-login">
              Connexion de développement (sans GitHub ni GitLab)
            </label>
            <div className="flex gap-2">
              <input id="dev-login" className="input" value={devLogin} onChange={(e) => setDevLogin(e.target.value)} />
              <button className="btn-outline shrink-0" aria-label="Connexion de développement">
                <LogIn className="size-4" />
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  )
}

/** Retour de GitHub/GitLab : le JWT arrive dans le fragment de l'URL (#token=…). */
export function AuthCallback() {
  const { login } = useAuth()
  const navigate = useNavigate()
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
    if (token) {
      login(token)
      window.history.replaceState(null, '', '/auth/callback')
      navigate('/', { replace: true })
    } else {
      navigate('/connexion?erreur=etat', { replace: true })
    }
  }, [login, navigate])
  return null
}
