import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ChevronDown, ChevronRight, GitBranch } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { PROVIDER_LABEL, ProviderMark, type Provider } from '../components/BrandIcons'
import { Header } from '../components/Header'
import { cx } from '../components/ui'
import { useAccount } from '../lib/account'
import { api } from '../lib/api'

/** « Nouveau projet » : dépôt importé, compte Vibe Manager, nom du projet, branche suivie. */
export function ConfigureImport() {
  const [params] = useSearchParams()
  const provider = (params.get('fournisseur') === 'gitlab' ? 'gitlab' : 'github') as Provider
  const repo = params.get('depot') ?? ''
  const { accounts, current, setCurrentId } = useAccount()
  // compte associé au compte GitHub/GitLab du dépôt, sinon le compte affiché
  const [accountId, setAccountId] = useState<number | null>(Number(params.get('compte')) || null)
  const [name, setName] = useState(repo.split('/').at(-1) ?? '')
  const [branch, setBranch] = useState(params.get('branche') || 'main')
  const [open, setOpen] = useState(false)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const target = (accountId && accounts.some((a) => a.id === accountId) ? accountId : null) ?? current?.id ?? null

  const create = useMutation({
    mutationFn: () => api.createProject(target!, { name: name.trim(), provider, repo, default_branch: branch.trim() || 'main' }),
    onSuccess: async (p) => {
      await qc.invalidateQueries({ queryKey: ['projects'] })
      await qc.invalidateQueries({ queryKey: ['accounts'] })
      await qc.invalidateQueries({ queryKey: ['git-repos'] })
      setCurrentId(p.account_id)
      navigate(`/projets/${p.id}/reglages`)
    },
  })

  if (!repo) return <Navigate to="/projets/nouveau" replace />

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <Link to={`/projets/nouveau?fournisseur=${provider}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Choisir un autre dépôt
        </Link>
        <h1 className="text-[1.75rem] font-bold tracking-tight">Nouveau projet</h1>

        <form
          className="card mt-6 p-6"
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate()
          }}
        >
          <div className="rounded-xl bg-surface-2 px-4 py-3">
            <div className="text-xs text-muted">Import depuis {PROVIDER_LABEL[provider]}</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="flex items-center gap-2 font-semibold">
                <ProviderMark provider={provider} /> {repo}
              </span>
              <span className="flex items-center gap-1.5 font-mono text-sm text-muted">
                <GitBranch className="size-4" /> {branch}
              </span>
            </div>
          </div>

          <p className="mt-5 text-sm text-ink-2">Choisissez le compte où créer le projet et donnez-lui un nom.</p>
          <div className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <div>
              <label className="label" htmlFor="acc">
                Compte Vibe Manager
              </label>
              <div className="relative">
                <select id="acc" className="input cursor-pointer appearance-none pr-9" value={target ?? ''} onChange={(e) => setAccountId(Number(e.target.value))}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
              </div>
            </div>
            <span className="hidden pb-2 text-xl text-line-strong sm:block">/</span>
            <div>
              <label className="label" htmlFor="pname">
                Nom du projet
              </label>
              <input id="pname" className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          </div>

          <div className="mt-5 border-t border-line pt-5">
            <label className="label" htmlFor="branch">
              Branche suivie
            </label>
            <div className="relative">
              <GitBranch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input id="branch" className="input pl-9 font-mono" value={branch} onChange={(e) => setBranch(e.target.value)} />
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-line">
            <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              <ChevronRight className={cx('size-4 text-muted transition-transform', open && 'rotate-90')} /> Et ensuite ?
            </button>
            <AnimatePresence initial={false}>
              {open && (
                <motion.ol
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="list-decimal space-y-1 overflow-hidden pr-4 pb-4 pl-11 text-sm text-ink-2"
                >
                  <li>Générez la clé API du projet (page Réglages, ouverte juste après).</li>
                  <li>
                    Dans le dépôt, installez le plugin Vibe Manager et lancez la compétence <span className="font-mono text-xs">init</span>.
                  </li>
                  <li>
                    En fin de session, <span className="font-mono text-xs">sync-hub</span> envoie besoins, architecture et couverture.
                  </li>
                </motion.ol>
              )}
            </AnimatePresence>
          </div>

          {create.isError && <p className="mt-4 text-sm text-orange">{(create.error as Error).message}</p>}
          <button
            className="btn mt-6 w-full bg-[#1f2328] py-3 text-white hover:bg-black dark:bg-white dark:text-[#1f2328] dark:hover:bg-slate-200"
            disabled={!name.trim() || !target || create.isPending}
          >
            {create.isPending ? 'Création…' : 'Créer le projet'}
          </button>
        </form>
      </main>
    </div>
  )
}
