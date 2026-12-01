import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, FolderGit2, GitCommitHorizontal, ListChecks, LogOut, Moon, Plus, Search, Sun, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAccount } from '../lib/account'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { initials, STATUT_LABEL, timeAgo } from '../lib/format'
import { useTheme } from '../lib/theme'
import { PROVIDER_LABEL, ProviderMark, ProviderTabs, type Provider } from './BrandIcons'
import { Logo } from './Logo'
import { cx, Modal } from './ui'

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOut()
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, onOut])
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const opt = (t: 'dark' | 'light', icon: ReactNode, label: string) => (
    <button
      role="radio"
      aria-checked={theme === t}
      onClick={() => setTheme(t)}
      className={cx(
        'relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
        theme === t ? 'text-ink' : 'text-muted hover:text-ink',
      )}
    >
      {theme === t && <motion.span layoutId="theme-pill" className="absolute inset-0 rounded-full bg-surface-3" transition={{ duration: 0.2 }} />}
      <span className="relative flex items-center gap-1.5">
        {icon}
        <span className="hidden sm:inline">{label}</span>
      </span>
    </button>
  )
  return (
    <div role="radiogroup" aria-label="Thème" className="flex rounded-full border border-line bg-surface p-1">
      {opt('dark', <Moon className="size-3.5" />, 'Sombre')}
      {opt('light', <Sun className="size-3.5" />, 'Clair')}
    </div>
  )
}

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function SearchBox() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { current } = useAccount()
  const dq = useDebounced(q.trim())
  useClickOutside(ref, () => setOpen(false))

  const { data, isFetching } = useQuery({
    queryKey: ['search', dq, current?.id],
    queryFn: () => api.search(dq, current?.id),
    enabled: dq.length >= 2,
    staleTime: 30_000,
  })

  const go = (to: string) => {
    setOpen(false)
    setQ('')
    navigate(to)
  }
  const total = data ? data.projets.length + data.besoins.length + data.commits.length : 0

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        className="input rounded-xl py-2 pl-9"
        placeholder="Rechercher un projet, un besoin, un commit…"
        aria-label="Recherche globale"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      <AnimatePresence>
        {open && dq.length >= 2 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="card absolute top-full right-0 left-0 z-40 mt-2 max-h-[60vh] overflow-y-auto p-2 shadow-pop"
          >
            {isFetching && !data && <div className="p-3 text-sm text-muted">Recherche…</div>}
            {data && total === 0 && <div className="p-3 text-sm text-muted">Aucun résultat pour « {dq} ».</div>}
            {data && data.projets.length > 0 && (
              <Group title="Projets">
                {data.projets.map((p) => (
                  <ResultRow key={p.id} icon={<FolderGit2 className="size-4" />} onClick={() => go(`/projets/${p.id}/besoins`)}>
                    <span className="font-medium">{p.name}</span>
                    <span className="truncate text-xs text-muted">{p.repo}</span>
                  </ResultRow>
                ))}
              </Group>
            )}
            {data && data.besoins.length > 0 && (
              <Group title="Besoins">
                {data.besoins.map((b) => (
                  <ResultRow key={`${b.project_id}-${b.id}`} icon={<ListChecks className="size-4" />} onClick={() => go(`/projets/${b.project_id}/besoins`)}>
                    <span className="font-mono text-xs text-primary">{b.id}</span>
                    <span className="truncate font-medium">{b.titre}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">
                      {b.project} · {STATUT_LABEL[b.statut]}
                    </span>
                  </ResultRow>
                ))}
              </Group>
            )}
            {data && data.commits.length > 0 && (
              <Group title="Commits">
                {data.commits.map((c) => (
                  <ResultRow
                    key={`${c.project_id}-${c.sha}`}
                    icon={<GitCommitHorizontal className="size-4" />}
                    onClick={() => go(`/projets/${c.project_id}/besoins?commit=${c.short_sha}`)}
                  >
                    <span className="sha">{c.short_sha}</span>
                    <span className="truncate">{c.message}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">
                      {c.project} · {timeAgo(c.committed_at)}
                    </span>
                  </ResultRow>
                ))}
              </Group>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-1">
      <div className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">{title}</div>
      {children}
    </div>
  )
}

function ResultRow({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-2">
      <span className="text-muted">{icon}</span>
      {children}
    </button>
  )
}

export function Avatar({ name, url, size = 32 }: { name: string | null; url?: string | null; size?: number }) {
  return url ? (
    <img src={url} alt="" width={size} height={size} className="rounded-full" />
  ) : (
    <span
      style={{ width: size, height: size }}
      className="flex items-center justify-center rounded-full bg-gradient-to-br from-[#2b6ff2] to-[#7c3aed] text-xs font-bold text-white"
    >
      {initials(name)}
    </span>
  )
}

export function AccountMenu({ showUser = true }: { showUser?: boolean }) {
  const { user, logout } = useAuth()
  const { accounts, current, setCurrentId } = useAccount()
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  useClickOutside(ref, () => setOpen(false))
  if (!user) return null

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-full border border-line bg-surface py-1 pr-3 pl-1 hover:bg-surface-2"
      >
        <Avatar name={user.name ?? user.login} url={user.avatar_url} />
        <span className="hidden text-left leading-tight md:block">
          {showUser ? (
            <>
              <span className="block text-sm font-semibold">{user.name ?? user.login}</span>
              <span className="block text-xs text-muted">{current?.name}</span>
            </>
          ) : (
            <span className="block text-sm font-semibold">{current?.name}</span>
          )}
        </span>
        <ChevronDown className="size-4 text-muted" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="card absolute top-full right-0 z-40 mt-2 w-64 p-2 shadow-pop"
          >
            <div className="px-2 pt-1 pb-2 text-[11px] font-semibold tracking-wide text-muted uppercase">Comptes</div>
            {accounts.map((a) => (
              <button
                key={a.id}
                role="menuitemradio"
                aria-checked={a.id === current?.id}
                className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-surface-2"
                onClick={() => {
                  setCurrentId(a.id)
                  setOpen(false)
                  navigate('/')
                }}
              >
                <span className="flex min-w-0 items-center gap-1.5 text-left">
                  {a.git_provider && <ProviderMark provider={a.git_provider} className="size-3.5 shrink-0" />}
                  <span className="truncate">{a.name}</span>
                  <span className="shrink-0 text-xs text-muted">· {a.projects_count} projets</span>
                </span>
                {a.id === current?.id && <Check className="size-4 text-primary" />}
              </button>
            ))}
            <button
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted hover:bg-surface-2 hover:text-ink"
              onClick={() => {
                setCreating(true)
                setOpen(false)
              }}
            >
              <Plus className="size-4" /> Ajouter un compte
            </button>
            <GitAccounts />
            <div className="my-1 border-t border-line" />
            <button
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted hover:bg-surface-2 hover:text-ink"
              onClick={() => {
                logout()
                navigate('/connexion')
              }}
            >
              <LogOut className="size-4" /> Se déconnecter
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <AddAccountModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => setCurrentId(id)} />
    </div>
  )
}

/** Comptes GitHub / GitLab reliés, avec possibilité d'en retirer un. */
function GitAccounts() {
  const qc = useQueryClient()
  const { data = [] } = useQuery({ queryKey: ['connections'], queryFn: api.connections })
  if (!data.length) return null
  return (
    <>
      <div className="my-1 border-t border-line" />
      <div className="px-2 pt-1 pb-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">Comptes Git reliés</div>
      {data.map((c) => (
        <div key={c.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm">
          <ProviderMark provider={c.provider} className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{c.login}</span>
          <button
            className="rounded p-0.5 text-muted opacity-0 group-hover:opacity-100 hover:text-orange focus:opacity-100"
            aria-label={`Retirer ${PROVIDER_LABEL[c.provider]} ${c.login}`}
            onClick={async () => {
              await api.deleteConnection(c.id)
              qc.invalidateQueries({ queryKey: ['connections'] })
              qc.invalidateQueries({ queryKey: ['git-repos'] })
              qc.invalidateQueries({ queryKey: ['me'] })
            }}
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </>
  )
}

/**
 * « Ajouter un compte », comme la page de connexion : onglets GitHub | GitLab puis « Continuer avec… ».
 * Le compte Git est relié à l'utilisateur et un compte Vibe Manager à son nom est créé.
 * On peut aussi créer un compte vide (sans Git).
 */
function AddAccountModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: number) => void }) {
  const [provider, setProvider] = useState<Provider>('github')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const qc = useQueryClient()
  const config = useQuery({ queryKey: ['auth-config'], queryFn: api.authConfig, enabled: open, retry: false })
  const enabled = config.data?.[provider] ?? false

  return (
    <Modal open={open} onClose={onClose} title="Ajouter un compte">
      <p className="-mt-2 mb-4 text-sm text-muted">Reliez un autre compte GitHub ou GitLab (personnel, école, entreprise…).</p>
      <ProviderTabs value={provider} onChange={setProvider} />
      <button
        className="btn mt-5 w-full bg-[#1f2328] py-2.5 text-white hover:bg-black disabled:opacity-50 dark:bg-white dark:text-[#1f2328] dark:hover:bg-slate-200"
        disabled={!enabled || busy}
        onClick={async () => {
          setBusy(true)
          try {
            window.location.assign(await api.linkProvider(provider, 'compte'))
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Connexion impossible')
            setBusy(false)
          }
        }}
      >
        <ProviderMark provider={provider} /> Continuer avec {PROVIDER_LABEL[provider]}
      </button>
      {config.data && !enabled && (
        <p className="mt-2 text-center text-xs text-muted">{PROVIDER_LABEL[provider]} OAuth n'est pas configuré sur l'API.</p>
      )}
      {provider === 'github' && enabled && (
        <p className="mt-2 text-center text-xs text-muted">GitHub vous proposera de choisir le compte à utiliser.</p>
      )}
      {error && <p className="mt-2 text-center text-xs text-orange">{error}</p>}

      <div className="my-5 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> ou créer un compte sans Git <span className="h-px flex-1 bg-line" />
      </div>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            const acc = await api.createAccount(name.trim())
            await qc.invalidateQueries({ queryKey: ['accounts'] })
            onCreated(acc.id)
            setName('')
            onClose()
          } finally {
            setBusy(false)
          }
        }}
      >
        <label htmlFor="acc-name" className="sr-only">
          Nom du compte
        </label>
        <input id="acc-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Équipe Fremia" />
        <button className="btn-outline shrink-0" disabled={!name.trim() || busy}>
          Créer
        </button>
      </form>
    </Modal>
  )
}

export function Header({ breadcrumb }: { breadcrumb?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-header/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-4 px-4 sm:px-6">
        <Link to="/" className="shrink-0">
          <Logo />
        </Link>
        <div className="hidden min-w-0 flex-1 items-center gap-6 md:flex">
          {breadcrumb ? <div className="truncate text-sm text-muted">{breadcrumb}</div> : <div className="ml-6 w-full"><SearchBox /></div>}
        </div>
        <div className="ml-auto flex items-center gap-3">
          {breadcrumb && (
            <div className="hidden w-64 xl:block">
              <SearchBox />
            </div>
          )}
          <ThemeToggle />
          <AccountMenu showUser={!breadcrumb} />
        </div>
      </div>
    </header>
  )
}
