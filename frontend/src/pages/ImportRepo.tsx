import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { ArrowLeft, ChevronDown, ExternalLink, Info, Lock, Search, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PROVIDER_LABEL, ProviderMark, ProviderTabs, type Provider } from '../components/BrandIcons'
import { Avatar, Header } from '../components/Header'
import { Badge, ErrorState, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import type { GitRepos } from '../lib/types'

const ERREURS: Record<string, string> = {
  deja_lie: 'Ce compte est déjà lié à un autre utilisateur du Hub.',
  github: 'La connexion à GitHub a échoué. Réessayez.',
  gitlab: 'La connexion à GitLab a échoué. Réessayez.',
}

/** « Importer un dépôt Git » : choix du fournisseur, du propriétaire, recherche et import. */
export function ImportRepo() {
  const [params, setParams] = useSearchParams()
  const provider = (params.get('fournisseur') === 'gitlab' ? 'gitlab' : 'github') as Provider
  const setProvider = (p: Provider) => setParams({ fournisseur: p }, { replace: true })
  const erreur = ERREURS[params.get('erreur') ?? '']
  const repos = useQuery({ queryKey: ['git-repos', provider], queryFn: () => api.gitRepos(provider) })

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Projets
        </Link>
        <h1 className="text-[1.75rem] font-bold tracking-tight">Connecter un dépôt</h1>
        <p className="mt-1 text-sm text-muted">Choisissez où se trouve le code, puis le dépôt à suivre avec Vibe Manager.</p>

        <div className="card mt-6 overflow-hidden">
          <div className="px-6 pt-2">
            <ProviderTabs value={provider} onChange={setProvider} />
          </div>
          <div className="p-6">
            {erreur && (
              <div role="alert" className="mb-4 rounded-xl bg-orange-soft px-3 py-2 text-sm text-orange">
                {erreur}
                {params.get('detail') && <span className="mt-1 block font-mono text-xs">Cause : {params.get('detail')}</span>}
              </div>
            )}
            {repos.isPending ? (
              <Spinner />
            ) : repos.isError ? (
              <div className="text-center">
                <ErrorState error={repos.error} />
                <button
                  className="btn-outline mt-3"
                  onClick={async () => window.location.assign(await api.linkProvider(provider, 'import'))}
                >
                  <ProviderMark provider={provider} /> Reconnecter {PROVIDER_LABEL[provider]}
                </button>
              </div>
            ) : !repos.data.connected && !repos.data.demo ? (
              <ConnectProvider provider={provider} configured={repos.data.configured} />
            ) : (
              <RepoPicker data={repos.data} />
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

function ConnectProvider({ provider, configured }: { provider: Provider; configured: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col items-center py-8 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-[#1f2328] text-white dark:bg-white dark:text-[#1f2328]">
        <ProviderMark provider={provider} className="size-8" />
      </div>
      <h2 className="mt-4 text-xl font-bold">Connecter {PROVIDER_LABEL[provider]}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted">
        Autorisez Vibe Manager à lire vos dépôts {PROVIDER_LABEL[provider]} (et ceux de vos organisations) pour les importer.
      </p>
      <button
        className="btn mt-5 bg-[#1f2328] px-5 py-2.5 text-white hover:bg-black disabled:opacity-50 dark:bg-white dark:text-[#1f2328]"
        disabled={!configured || busy}
        onClick={async () => {
          setBusy(true)
          try {
            window.location.assign(await api.linkProvider(provider))
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Connexion impossible')
            setBusy(false)
          }
        }}
      >
        <ProviderMark provider={provider} /> Continuer avec {PROVIDER_LABEL[provider]}
      </button>
      {!configured && <p className="mt-2 text-xs text-muted">{PROVIDER_LABEL[provider]} OAuth n'est pas configuré sur l'API.</p>}
      {error && <p className="mt-2 text-xs text-orange">{error}</p>}
    </div>
  )
}

function RepoPicker({ data }: { data: GitRepos }) {
  const navigate = useNavigate()
  // comptes reliés d'abord, puis les propriétaires des dépôts en collaboration (personnes, organisations)
  const mine = useMemo(() => new Set((data.accounts ?? []).map((a) => a.toLowerCase())), [data.accounts])
  const owners = useMemo(() => {
    const m = new Map<string, string | null>()
    data.repos.forEach((r) => m.has(r.owner) || m.set(r.owner, r.owner_avatar))
    return [...m.entries()].sort(([a], [b]) => Number(!mine.has(a.toLowerCase())) - Number(!mine.has(b.toLowerCase())))
  }, [data.repos, mine])
  const [owner, setOwner] = useState<string>('') // '' = tous les propriétaires
  const [q, setQ] = useState('')
  const list = data.repos.filter((r) => (!owner || r.owner === owner) && r.full_name.toLowerCase().includes(q.trim().toLowerCase()))
  const isCollab = (o: string) => mine.size > 0 && !mine.has(o.toLowerCase())
  const collab = (r: GitRepos['repos'][number]) => isCollab(r.owner)
  const label = PROVIDER_LABEL[data.provider]

  return (
    <div>
      <h2 className="mb-4 text-xl font-bold">Importer un dépôt Git</h2>
      {data.demo && (
        <div className="mb-4 flex gap-2 rounded-xl bg-primary-soft px-3 py-2 text-xs text-ink-2">
          <Info className="mt-px size-4 shrink-0 text-primary" />
          Dépôts de démonstration : {label} OAuth n'est pas configuré sur l'API (mode développement).
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative sm:w-64">
          <span className="sr-only">Propriétaire</span>
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">
            {owner ? <Avatar name={owner} url={owners.find(([o]) => o === owner)?.[1]} size={20} /> : <Users className="size-4 text-muted" />}
          </span>
          <select aria-label="Propriétaire" className="input cursor-pointer appearance-none pr-9 pl-10 font-medium" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Tous les propriétaires ({data.repos.length})</option>
            {owners.map(([o]) => (
              <option key={o} value={o}>
                {o}
                {isCollab(o) ? ' · collaboration' : ''}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
        </label>
        <label className="relative flex-1">
          <span className="sr-only">Rechercher un dépôt</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input type="search" className="input pl-9" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line">
        {list.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">Aucun dépôt.</li>}
        {list.map((r, i) => (
          <motion.li
            key={r.full_name}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: i * 0.02 }}
            className="flex items-center gap-3 bg-surface px-4 py-3"
          >
            <ProviderMark provider={data.provider} className="size-5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              {!owner && <span className="text-muted">{r.owner}/</span>}
              <span className="font-semibold">{r.name}</span>
              {r.private && <Lock className="ml-1.5 inline size-3.5 text-muted" aria-label="privé" />}
              {collab(r) && (
                <Badge tone="violet" className="ml-2 align-middle">
                  Collaboration
                </Badge>
              )}
              <span className="text-sm text-muted"> · {r.updated_at ? timeAgo(r.updated_at) : r.default_branch}</span>
            </div>
            {r.project_id ? (
              <Link to={`/projets/${r.project_id}/besoins`}>
                <Badge tone="green">Déjà importé</Badge>
              </Link>
            ) : (
              <button
                className="btn bg-[#1f2328] px-4 py-1.5 text-white hover:bg-black dark:bg-white dark:text-[#1f2328] dark:hover:bg-slate-200"
                onClick={() =>
                  navigate(
                    `/projets/nouveau/configurer?${new URLSearchParams({ fournisseur: data.provider, depot: r.full_name, branche: r.default_branch, ...(r.account_id ? { compte: String(r.account_id) } : {}) })}`,
                  )
                }
              >
                Importer
              </button>
            )}
          </motion.li>
        ))}
      </ul>

      {!data.demo && <AddOtherAccount provider={data.provider} accounts={data.accounts ?? []} />}
      <p className="mt-4 text-sm text-muted">
        Dépôt manquant ?{' '}
        {data.permissions_url ? (
          <a href={data.permissions_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-ink hover:underline">
            Ajuster les permissions {label} <ExternalLink className="size-3" />
          </a>
        ) : (
          <span className="font-semibold text-ink">Ajuster les permissions {label}</span>
        )}
      </p>
    </div>
  )
}

function AddOtherAccount({ provider, accounts }: { provider: Provider; accounts: string[] }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>
        Comptes {PROVIDER_LABEL[provider]} : <span className="font-medium text-ink">{accounts.join(', ')}</span>
      </span>
      <button
        className="btn-ghost px-2 py-1 text-sm text-primary hover:text-primary"
        onClick={async () => window.location.assign(await api.linkProvider(provider, 'import'))}
      >
        + Ajouter un autre compte {PROVIDER_LABEL[provider]}
      </button>
    </div>
  )
}
