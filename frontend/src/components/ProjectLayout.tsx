import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { ArrowLeft, ChevronDown, ListChecks, Network, PieChart, RefreshCw, Settings } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAccount } from '../lib/account'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import type { SynchroGit } from '../lib/types'
import { Header } from './Header'
import { cx, ErrorState, Spinner } from './ui'

const NAV = [
  { to: 'besoins', label: 'Besoins', icon: ListChecks },
  { to: 'architecture', label: 'Architecture', icon: Network },
  { to: 'coverage', label: 'Coverage', icon: PieChart },
  { to: 'reglages', label: 'Réglages', icon: Settings },
]

const SECTION_LABEL: Record<string, string> = { besoins: 'Besoins', architecture: 'Architecture', coverage: 'Coverage', reglages: 'Réglages' }

export function useProjectId(): number {
  const { projectId } = useParams()
  return Number(projectId)
}

export function ProjectLayout() {
  const id = useProjectId()
  const { current } = useAccount()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const section = pathname.split('/')[3] ?? 'besoins'
  const project = useQuery({ queryKey: ['project', id], queryFn: () => api.project(id) })
  // à chaque ouverture du projet : on compare le dernier commit GitHub au dernier commit connu et on met à jour
  const qc = useQueryClient()
  const synchro = useQuery({ queryKey: ['synchro-git', id], queryFn: () => api.synchroGit(id), retry: false, staleTime: 0 })
  useEffect(() => {
    if (synchro.data?.etat === 'mis_a_jour') qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'synchro-git' })
  }, [synchro.data, qc])
  const siblings = useQuery({
    queryKey: ['projects', current?.id, 'all', ''],
    queryFn: () => api.projects(current!.id),
    enabled: !!current,
  })

  const crumb = (
    <>
      {current?.name.replace(/^Compte /, '')} / <span className="font-medium text-ink">{project.data?.name ?? '…'}</span> /{' '}
      <span className="font-medium text-ink">{SECTION_LABEL[section] ?? ''}</span>
    </>
  )

  return (
    <div className="min-h-screen">
      <Header breadcrumb={crumb} />
      <div className="mx-auto flex max-w-[1600px] gap-8 px-4 py-6 sm:px-6">
        <aside className="hidden w-52 shrink-0 lg:block">
          <div className="sticky top-22 space-y-4">
            <label className="card relative block px-3 py-2.5">
              <span className="block text-[11px] text-muted">Projet</span>
              <select
                aria-label="Changer de projet"
                className="w-full cursor-pointer appearance-none bg-transparent pr-6 text-sm font-semibold text-ink focus:outline-none"
                value={id}
                onChange={(e) => navigate(`/projets/${e.target.value}/${section}`)}
              >
                {(siblings.data ?? (project.data ? [project.data] : [])).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 bottom-3 size-4 text-muted" />
            </label>
            <nav className="space-y-1" aria-label="Sections du projet">
              {NAV.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    cx(
                      'flex items-center gap-3 rounded-xl border-l-[3px] px-3 py-2.5 text-sm transition-colors',
                      isActive
                        ? 'border-primary bg-primary-soft font-semibold text-ink'
                        : 'border-transparent text-ink-2 hover:bg-surface-2',
                    )
                  }
                >
                  <Icon className="size-4 text-primary" /> {label}
                </NavLink>
              ))}
            </nav>
            <div className="border-t border-line" />
            {project.data && (
              <SyncStatus
                last={project.data.last_sync_at}
                sha={project.data.last_commit?.short_sha}
                branch={project.data.default_branch}
                synchro={synchro.isFetching ? 'en_cours' : synchro.isError ? { etat: 'erreur', message: (synchro.error as Error).message } : synchro.data}
              />
            )}
            <NavLink to="/" className="flex items-center gap-1.5 px-1 text-sm text-muted hover:text-ink">
              <ArrowLeft className="size-3.5" /> Tous les projets
            </NavLink>
          </div>
        </aside>
        <main className="min-w-0 flex-1">
          {/* navigation compacte sur mobile */}
          <nav className="mb-4 flex gap-1 overflow-x-auto lg:hidden" aria-label="Sections du projet (mobile)">
            {NAV.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => cx('rounded-lg px-3 py-1.5 text-sm whitespace-nowrap', isActive ? 'bg-primary-soft font-semibold' : 'text-muted')}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          {project.isPending ? <Spinner /> : project.isError ? <ErrorState error={project.error} /> : <Outlet />}
        </main>
      </div>
    </div>
  )
}

function SyncStatus({
  last,
  sha,
  branch,
  synchro,
}: {
  last: string | null
  sha?: string
  branch: string
  synchro?: SynchroGit | 'en_cours'
}) {
  const recent = last && Date.now() - new Date(last).getTime() < 7 * 86400_000
  if (synchro === 'en_cours')
    return (
      <div className="card flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-ink">
        <RefreshCw className="size-3.5 animate-spin text-primary" /> Synchronisation avec GitHub…
      </div>
    )
  const aJour = synchro?.etat === 'a_jour' || synchro?.etat === 'mis_a_jour'
  return (
    <div className="card px-3 py-2.5 text-xs leading-relaxed">
      <div className="flex items-center gap-1.5 font-semibold text-ink">
        <span className={cx('size-2 rounded-full', aJour ? 'bg-green' : synchro?.etat === 'erreur' ? 'bg-orange' : last ? (recent ? 'bg-green' : 'bg-orange') : 'bg-line-strong')} />
        {aJour ? 'À jour avec GitHub' : synchro?.etat === 'erreur' ? 'Synchro GitHub impossible' : last ? 'Synchronisé' : 'Jamais synchronisé'}
      </div>
      {synchro?.etat === 'erreur' && <div className="text-orange">{synchro.message}</div>}
      {synchro?.etat === 'mis_a_jour' && synchro.maj && synchro.maj.length > 0 && (
        <div className="text-muted">Mis à jour : {synchro.maj.join(', ')}</div>
      )}
      {last && (
        <div className="text-muted">
          {timeAgo(last)} {sha && <>· <span className="sha">{sha}</span></>}
          <br />
          branche {branch}
        </div>
      )}
    </div>
  )
}
