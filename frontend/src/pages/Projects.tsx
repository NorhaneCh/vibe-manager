import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Archive, ArchiveRestore, FolderGit2, MoreHorizontal, Plus, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { GithubMark, GitlabMark, PROVIDER_HOST } from '../components/BrandIcons'
import { Header } from '../components/Header'
import { Badge, cx, EmptyState, ErrorState, Modal, PageHeader, ProgressBar, Segmented, Spinner } from '../components/ui'
import { useAccount } from '../lib/account'
import { api } from '../lib/api'
import { coverageTone, timeAgo, toneBg, toneText } from '../lib/format'
import type { ProjectCard } from '../lib/types'

type Filter = 'all' | 'active' | 'archived'

export function Projects() {
  const { current, setCurrentId } = useAccount()
  const [params, setParams] = useSearchParams()
  const qc = useQueryClient()
  // Retour de « Ajouter un compte » : on bascule sur le compte créé pour le compte Git relié
  useEffect(() => {
    const compte = Number(params.get('compte'))
    if (compte) {
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['connections'] })
      qc.invalidateQueries({ queryKey: ['me'] })
      setCurrentId(compte)
      setParams({}, { replace: true })
    }
  }, [params, setParams, setCurrentId, qc])
  const gitError = params.get('erreur')
  const [filter, setFilter] = useState<Filter>('all')
  const [creating, setCreating] = useState(false)
  const projects = useQuery({
    queryKey: ['projects', current?.id, filter, ''],
    queryFn: () => api.projects(current!.id, filter),
    enabled: !!current,
  })
  const count = current?.projects_count ?? 0

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8">
        <PageHeader
          title="Projets"
          subtitle={current ? `${current.name} · ${count} projet${count > 1 ? 's' : ''} suivi${count > 1 ? 's' : ''} par Vibe Manager` : ' '}
          actions={
            <>
              <Segmented<Filter>
                label="Filtrer les projets"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'Tous' },
                  { value: 'active', label: 'Actifs' },
                  { value: 'archived', label: 'Archivés' },
                ]}
              />
              <button className="btn-primary" onClick={() => setCreating(true)} disabled={!current}>
                <Plus className="size-4" /> Nouveau projet
              </button>
            </>
          }
        />
        {gitError && (
          <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-orange-soft px-4 py-3 text-sm text-orange">
            <span>
              L'ajout du compte {gitError === 'gitlab' ? 'GitLab' : 'GitHub'} a échoué. Réessayez ; si le problème continue, regardez le terminal du
              backend.
              {params.get('detail') && <span className="mt-1 block font-mono text-xs">Cause : {params.get('detail')}</span>}
            </span>
            <button className="font-semibold underline" onClick={() => setParams({}, { replace: true })}>
              Fermer
            </button>
          </div>
        )}
        {!current || projects.isPending ? (
          <Spinner />
        ) : projects.isError ? (
          <ErrorState error={projects.error} />
        ) : projects.data.length === 0 && filter !== 'all' ? (
          <EmptyState icon={<FolderGit2 className="size-5" />} title={filter === 'archived' ? 'Aucun projet archivé' : 'Aucun projet actif'} />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {projects.data.map((p, i) => (
              <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                <ProjectCardView p={p} />
              </motion.div>
            ))}
            {filter !== 'archived' && (
              <Link
                to="/projets/nouveau"
                className="flex min-h-56 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line-strong/70 p-6 text-center transition-colors hover:border-primary hover:bg-primary-soft/40"
              >
                <span className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-primary shadow-card">
                  <Plus className="size-5" />
                </span>
                <span className="mt-3 text-sm font-semibold">Connecter un dépôt GitHub ou GitLab</span>
                <span className="mt-1 text-xs text-muted">puis installer le plugin et lancer « init »</span>
              </Link>
            )}
          </div>
        )}
      </main>
      <NewProjectModal open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}

function ProjectCardView({ p }: { p: ProjectCard }) {
  const tone = coverageTone(p.coverage)
  return (
    <div className="card group relative flex h-full flex-col p-5 transition-shadow hover:shadow-pop">
      <Link to={`/projets/${p.id}/besoins`} className="absolute inset-0 rounded-2xl" aria-label={`Ouvrir ${p.name}`} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-[1.05rem] font-bold">{p.name}</h2>
          <div className="truncate text-xs text-muted">{p.repo ? `${PROVIDER_HOST[p.provider]}/${p.repo}` : 'Aucun dépôt connecté'}</div>
        </div>
        <div className="relative z-10 flex items-center gap-1">
          {p.status === 'active' ? <Badge tone="primary">Actif</Badge> : <Badge>Archivé</Badge>}
          <CardMenu p={p} />
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm">
        {p.last_commit ? (
          <>
            <div className="text-xs text-muted">
              <span className="sha">{p.last_commit.short_sha}</span> · {timeAgo(p.last_commit.committed_at)}
            </div>
            <div className="mt-0.5 truncate font-medium">{p.last_commit.message ?? 'Commit sans message'}</div>
          </>
        ) : (
          <div className="py-1 text-xs text-muted">En attente du premier envoi du plugin</div>
        )}
      </div>
      <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
        <Stat label="Besoins" value={p.besoins_count ?? '—'} />
        <Stat label="Couverture" value={p.coverage !== null ? `${Math.round(p.coverage)} %` : '—'} className={toneText[tone]} />
        <Stat label="Tests OK" value={p.tests_total ? `${p.tests_passed}/${p.tests_total}` : '—'} />
      </div>
      <div className="mt-3">
        <ProgressBar value={p.coverage ?? 0} tone={toneBg[tone]} />
      </div>
    </div>
  )
}

function Stat({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted">{label}</div>
      <div className={cx('text-lg font-bold tabular-nums', className)}>{value}</div>
    </div>
  )
}

function CardMenu({ p }: { p: ProjectCard }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const toggle = useMutation({
    mutationFn: () => api.updateProject(p.id, { status: p.status === 'active' ? 'archived' : 'active' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  })
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  return (
    <div ref={ref} className="relative">
      <button
        className="rounded-md p-1 text-muted opacity-0 group-hover:opacity-100 hover:bg-surface-2 focus:opacity-100"
        aria-label={`Actions pour ${p.name}`}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div role="menu" className="card absolute top-full right-0 z-20 mt-1 w-44 p-1.5 shadow-pop">
          <button role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2" onClick={() => navigate(`/projets/${p.id}/reglages`)}>
            <Settings className="size-4 text-muted" /> Réglages
          </button>
          <button
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2"
            onClick={() => {
              toggle.mutate()
              setOpen(false)
            }}
          >
            {p.status === 'active' ? <Archive className="size-4 text-muted" /> : <ArchiveRestore className="size-4 text-muted" />}
            {p.status === 'active' ? 'Archiver' : 'Désarchiver'}
          </button>
        </div>
      )}
    </div>
  )
}

function NewProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { current } = useAccount()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [provider, setProvider] = useState<'github' | 'gitlab'>('github')
  const [repo, setRepo] = useState('')
  const [branch, setBranch] = useState('main')
  const [creerDepot, setCreerDepot] = useState(false)
  const [prive, setPrive] = useState(true)
  const creer = creerDepot && provider === 'github'
  const nomParDefaut = name.trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '')
  const create = useMutation({
    mutationFn: () =>
      api.createProject(
        current!.id,
        creer
          ? { name: name.trim(), provider, creer_depot: true, nom_depot: repo.trim() || null, prive }
          : { name: name.trim(), provider, repo: repo.trim() || null, default_branch: branch.trim() || 'main' },
      ),
    onSuccess: async (p) => {
      await qc.invalidateQueries({ queryKey: ['projects'] })
      await qc.invalidateQueries({ queryKey: ['accounts'] })
      onClose()
      setName('')
      setRepo('')
      navigate(`/projets/${p.id}/reglages`)
    },
  })

  return (
    <Modal open={open} onClose={onClose} title="Nouveau projet">
      <div className="mb-5 grid grid-cols-2 gap-2">
        <Link to="/projets/nouveau?fournisseur=github" className="btn-outline py-2.5">
          <GithubMark /> Importer de GitHub
        </Link>
        <Link to="/projets/nouveau?fournisseur=gitlab" className="btn-outline py-2.5">
          <GitlabMark /> Importer de GitLab
        </Link>
      </div>
      <div className="mb-4 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> ou saisir le projet à la main <span className="h-px flex-1 bg-line" />
      </div>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          create.mutate()
        }}
      >
        <div>
          <label className="label" htmlFor="name">
            Nom du projet
          </label>
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Vibe Manager" />
        </div>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <div>
            <label className="label" htmlFor="provider">
              Hébergeur
            </label>
            <select id="provider" className="input" value={provider} onChange={(e) => setProvider(e.target.value as 'github' | 'gitlab')}>
              <option value="github">GitHub</option>
              <option value="gitlab">GitLab</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="repo">
              {creer ? 'Nom du nouveau dépôt' : 'Dépôt (facultatif)'}
            </label>
            <input
              id="repo"
              className="input"
              placeholder={creer ? nomParDefaut || 'mon-projet' : 'proprietaire/depot'}
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
            />
          </div>
        </div>
        {provider === 'github' && (
          <div className="space-y-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={creerDepot} onChange={(e) => setCreerDepot(e.target.checked)} />
              Créer aussi le dépôt sur GitHub
            </label>
            {creer && (
              <>
                <label className="flex cursor-pointer items-center gap-2 pl-6">
                  <input type="checkbox" checked={prive} onChange={(e) => setPrive(e.target.checked)} />
                  Dépôt privé
                </label>
                <p className="pl-6 text-xs text-muted">
                  Le dépôt est créé sur votre compte GitHub relié, avec un README et la branche main.
                </p>
              </>
            )}
          </div>
        )}
        {!creer && (
          <div>
            <label className="label" htmlFor="branch">
              Branche suivie
            </label>
            <input id="branch" className="input" value={branch} onChange={(e) => setBranch(e.target.value)} />
          </div>
        )}
        {create.isError && <p className="text-sm text-orange">{(create.error as Error).message}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>
            Annuler
          </button>
          <button className="btn-primary" disabled={!name.trim() || create.isPending}>
            {create.isPending ? 'Création…' : creer ? 'Créer le projet et le dépôt' : 'Créer le projet'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
