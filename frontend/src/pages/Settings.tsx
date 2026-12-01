import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Check, Copy, KeyRound, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProjectId } from '../components/ProjectLayout'
import { Badge, ErrorState, Modal, PageHeader, Spinner } from '../components/ui'
import { useAccount } from '../lib/account'
import { api, API_URL } from '../lib/api'
import { timeAgo } from '../lib/format'

function CopyButton({ text, label = 'Copier' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="btn-outline px-2.5 py-1.5 text-xs"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setDone(true)
        setTimeout(() => setDone(false), 1500)
      }}
    >
      {done ? <Check className="size-3.5 text-green" /> : <Copy className="size-3.5" />} {done ? 'Copié' : label}
    </button>
  )
}

export function Settings() {
  const id = useProjectId()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const project = useQuery({ queryKey: ['project', id], queryFn: () => api.project(id) })
  const tokens = useQuery({ queryKey: ['tokens', id], queryFn: () => api.tokens(id) })
  const [newToken, setNewToken] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [name, setName] = useState<string | null>(null)
  const { accounts, setCurrentId } = useAccount()

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['project', id] })
    qc.invalidateQueries({ queryKey: ['projects'] })
  }
  const update = useMutation({ mutationFn: (b: Parameters<typeof api.updateProject>[1]) => api.updateProject(id, b), onSuccess: refresh })
  const create = useMutation({
    mutationFn: () => api.createToken(id, 'Plugin'),
    onSuccess: (t) => {
      setNewToken(t.token)
      qc.invalidateQueries({ queryKey: ['tokens', id] })
    },
  })
  const revoke = useMutation({ mutationFn: (tid: number) => api.deleteToken(id, tid), onSuccess: () => qc.invalidateQueries({ queryKey: ['tokens', id] }) })
  const remove = useMutation({
    mutationFn: () => api.deleteProject(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      navigate('/')
    },
  })

  if (project.isPending) return <Spinner />
  if (project.isError) return <ErrorState error={project.error} />
  const p = project.data
  const hubUrl = API_URL || window.location.origin
  const config = `hub_url: ${hubUrl}\nprojet_id: ${p.id}\ncle_api: ${newToken ?? '<votre clé API>'}\n`

  return (
    <div className="max-w-3xl">
      <PageHeader title="Réglages" subtitle="Projet, connexion du plugin Vibe Manager et clés API." />

      <section className="card p-5">
        <h2 className="font-semibold">Projet</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            if (name?.trim()) update.mutate({ name: name.trim() })
          }}
        >
          <div>
            <label className="label" htmlFor="pname">
              Nom
            </label>
            <input id="pname" className="input" value={name ?? p.name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button className="btn-primary self-end" disabled={!name?.trim() || name === p.name || update.isPending}>
            Enregistrer
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Dépôt :</span>
          <span className="font-mono text-xs">{p.repo ?? '—'}</span>
          <span className="text-muted">· branche</span>
          <span className="font-mono text-xs">{p.default_branch}</span>
          <span className="ml-auto">{p.status === 'active' ? <Badge tone="primary">Actif</Badge> : <Badge>Archivé</Badge>}</span>
        </div>
        <label className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Compte :</span>
          <select
            className="input w-auto py-1.5"
            value={p.account_id}
            onChange={(e) => {
              const id = Number(e.target.value)
              update.mutate({ account_id: id }, { onSuccess: () => {
                setCurrentId(id)
                qc.invalidateQueries({ queryKey: ['accounts'] })
              } })
            }}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted">Le projet n'apparaîtra plus que dans ce compte.</span>
        </label>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <button className="btn-outline" onClick={() => update.mutate({ status: p.status === 'active' ? 'archived' : 'active' })}>
            {p.status === 'active' ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
            {p.status === 'active' ? 'Archiver le projet' : 'Désarchiver le projet'}
          </button>
          <button className="btn-ghost text-orange hover:text-orange" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-4" /> Supprimer
          </button>
        </div>
      </section>

      <section className="card mt-5 p-5">
        <h2 className="font-semibold">Connecter le plugin</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
          <li>Générez une clé API ci-dessous (elle n'est affichée qu'une fois).</li>
          <li>
            Dans le dépôt, lancez la compétence <span className="font-mono text-xs">init</span> du plugin et renseignez ces valeurs dans{' '}
            <span className="font-mono text-xs">.vibe/config.yml</span>.
          </li>
          <li>
            En fin de session, la compétence <span className="font-mono text-xs">sync-hub</span> envoie besoins, architecture, couverture et tests.
          </li>
        </ol>
        <div className="relative mt-4">
          <pre className="overflow-x-auto rounded-xl bg-surface-2 p-4 font-mono text-xs leading-relaxed">{config}</pre>
          <div className="absolute top-2 right-2">
            <CopyButton text={config} />
          </div>
        </div>
        {newToken && (
          <div role="status" className="mt-4 rounded-xl border border-green/40 bg-green-soft p-3.5 text-sm">
            <div className="font-semibold text-green">Nouvelle clé créée : copiez-la maintenant.</div>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-surface px-2.5 py-1.5 font-mono text-xs">{newToken}</code>
              <CopyButton text={newToken} />
            </div>
          </div>
        )}
      </section>

      <section className="card mt-5 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Clés API</h2>
          <button className="btn-primary" onClick={() => create.mutate()} disabled={create.isPending}>
            <KeyRound className="size-4" /> Générer une clé
          </button>
        </div>
        {tokens.isPending ? (
          <Spinner />
        ) : tokens.data?.length ? (
          <ul className="mt-4 divide-y divide-line">
            {tokens.data.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-3 text-sm">
                <KeyRound className="size-4 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {t.name} <span className="font-mono text-xs text-muted">{t.prefix}…</span>
                  </div>
                  <div className="text-xs text-muted">
                    créée {timeAgo(t.created_at)} · {t.last_used_at ? `utilisée ${timeAgo(t.last_used_at)}` : 'jamais utilisée'}
                  </div>
                </div>
                <button className="btn-ghost text-xs" onClick={() => revoke.mutate(t.id)} aria-label={`Révoquer la clé ${t.prefix}`}>
                  Révoquer
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">Aucune clé : le plugin ne peut pas encore envoyer de données.</p>
        )}
      </section>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Supprimer le projet ?">
        <p className="text-sm text-ink-2">
          Tout l'historique de <strong>{p.name}</strong> (besoins, architecture, couverture, tests) et ses clés API seront supprimés. Cette action est
          définitive. Pour simplement le masquer, archivez-le.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-outline" onClick={() => setConfirmDelete(false)}>
            Annuler
          </button>
          <button className="btn bg-orange text-white hover:opacity-90" onClick={() => remove.mutate()} disabled={remove.isPending}>
            Supprimer définitivement
          </button>
        </div>
      </Modal>
    </div>
  )
}
