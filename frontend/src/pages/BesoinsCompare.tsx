import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, FileCode2 } from 'lucide-react'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useProjectId } from '../components/ProjectLayout'
import { Badge, ChangeSign, cx, ErrorState, PageHeader, Select, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { diffLignes, lignesVisibles, partieModifiee, type LigneDiff } from '../lib/diffLignes'
import { formatValue, fullDate } from '../lib/format'
import type { Besoin } from '../lib/types'

const CHAMP_LABEL: Record<string, string> = {
  titre: 'Titre',
  description: 'Description',
  brique: 'Brique',
  priorite: 'Priorité',
  statut: 'Statut',
  criteres: 'Critères',
  origine: 'Origine',
  depend_de: 'Dépend de',
}

export function BesoinsCompare() {
  const id = useProjectId()
  const [params, setParams] = useSearchParams()
  const [showYaml, setShowYaml] = useState(false)
  const timeline = useQuery({ queryKey: ['besoins-timeline', id], queryFn: () => api.besoinsTimeline(id) })
  const pts = timeline.data?.points ?? []
  const de = params.get('de') ?? pts.at(-2)?.short_sha ?? ''
  const a = params.get('a') ?? pts.at(-1)?.short_sha ?? ''
  const cmp = useQuery({ queryKey: ['besoins-compare', id, de, a], queryFn: () => api.besoinsCompare(id, de, a), enabled: !!de && !!a })

  const set = (k: 'de' | 'a', v: string) => setParams({ de, a, [k]: v }, { replace: true })

  return (
    <div>
      <Link to=".." relative="path" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> Besoins
      </Link>
      <PageHeader title="Comparer deux versions" subtitle="Différences de besoins.yml par ID stable : ajouts, modifications champ par champ, suppressions." />
      {timeline.isPending ? (
        <Spinner />
      ) : (
        <>
          <div className="card mb-5 flex flex-wrap items-center gap-3 p-4">
            <Select label="De" value={de} onChange={(v) => set('de', v)}>
              {pts.map((p) => (
                <option key={p.sha} value={p.short_sha}>
                  {p.short_sha} · {fullDate(p.committed_at)} ({p.count})
                </option>
              ))}
            </Select>
            <ArrowRight className="size-4 text-muted" />
            <Select label="À" value={a} onChange={(v) => set('a', v)}>
              {pts.map((p) => (
                <option key={p.sha} value={p.short_sha}>
                  {p.short_sha} · {fullDate(p.committed_at)} ({p.count})
                </option>
              ))}
            </Select>
            <button className="btn-ghost ml-auto" onClick={() => setShowYaml((s) => !s)} aria-pressed={showYaml}>
              <FileCode2 className="size-4" /> {showYaml ? 'Masquer' : 'Voir'} les fichiers YAML
            </button>
          </div>
          {cmp.isPending ? (
            <Spinner />
          ) : cmp.isError ? (
            <ErrorState error={cmp.error} />
          ) : (
            <>
              <div className="mb-4 flex flex-wrap gap-2">
                <Badge tone="green">+ {cmp.data.diff.ajoutes.length} ajoutés</Badge>
                <Badge tone="violet">~ {cmp.data.diff.modifies.length} modifiés</Badge>
                <Badge tone="orange">− {cmp.data.diff.supprimes.length} supprimés</Badge>
              </div>
              {showYaml && <YamlDiff de={cmp.data.de.short_sha} a={cmp.data.a.short_sha} yamlDe={cmp.data.yaml_de} yamlA={cmp.data.yaml_a} />}
              <div className="space-y-5">
                <Section title="Ajoutés" items={cmp.data.diff.ajoutes} type="ajout" />
                <div className="card p-5">
                  <h2 className="mb-3 font-semibold">Modifiés</h2>
                  {cmp.data.diff.modifies.length === 0 && <p className="text-sm text-muted">Aucun.</p>}
                  <ul className="space-y-3">
                    {cmp.data.diff.modifies.map((b) => (
                      <li key={b.id} className="rounded-xl bg-surface-2 p-3.5">
                        <div className="flex items-center gap-3">
                          <ChangeSign type="modification" />
                          <span className="font-mono text-xs text-muted">{b.id}</span>
                          <span className="font-medium">{b.titre}</span>
                        </div>
                        <dl className="mt-2.5 space-y-1.5 pl-9 text-sm">
                          {b.changements.map((c) => (
                            <div key={c.champ} className="grid gap-1 sm:grid-cols-[110px_1fr]">
                              <dt className="text-muted">{CHAMP_LABEL[c.champ] ?? c.champ}</dt>
                              <dd>
                                <span className="rounded bg-orange-soft px-1.5 text-orange line-through decoration-1">{formatValue(c.avant)}</span>{' '}
                                → <span className="rounded bg-green-soft px-1.5 text-green">{formatValue(c.apres)}</span>
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </li>
                    ))}
                  </ul>
                </div>
                <Section title="Supprimés" items={cmp.data.diff.supprimes} type="suppression" />
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

function Section({ title, items, type }: { title: string; items: Besoin[]; type: 'ajout' | 'suppression' }) {
  return (
    <div className="card p-5">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {items.length === 0 && <p className="text-sm text-muted">Aucun.</p>}
      <ul className="grid gap-2 md:grid-cols-2">
        {items.map((b) => (
          <li key={b.id} className="flex items-start gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
            <ChangeSign type={type} />
            <div className="min-w-0">
              <div className="font-mono text-[11px] text-muted">
                {b.id} · {b.brique} · {formatValue(b.statut)}
              </div>
              <div className="text-sm font-medium">{b.titre}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Les deux fichiers besoins.yml côte à côte, lignes alignées, différences surlignées. */
export function YamlDiff({ de, a, yamlDe, yamlA }: { de: string; a: string; yamlDe: string; yamlA: string }) {
  const [tout, setTout] = useState(false)
  const lignes = useMemo(() => diffLignes(yamlDe, yamlA), [yamlDe, yamlA])
  const visibles = useMemo(() => lignesVisibles(lignes), [lignes])
  const nbChangements = lignes.filter((l) => l.type !== 'egal').length

  const rangees: ReactNode[] = []
  let masquees = 0
  const replier = (cle: string) => {
    if (masquees > 0)
      rangees.push(
        <div key={cle} className="col-span-2 bg-surface-2 px-4 py-1 text-center text-[11px] text-muted">
          … {masquees} ligne{masquees > 1 ? 's' : ''} identique{masquees > 1 ? 's' : ''}
        </div>,
      )
    masquees = 0
  }
  lignes.forEach((l, k) => {
    if (!tout && !visibles[k]) {
      masquees++
      return
    }
    replier(`r${k}`)
    rangees.push(<Rangee key={k} l={l} />)
  })
  replier('fin')

  return (
    <div className="card mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2 text-xs text-muted">
        <span>
          besoins.yml @ <span className="sha">{de}</span> → <span className="sha">{a}</span>
        </span>
        <span>
          {nbChangements === 0 ? 'Aucune différence' : `${nbChangements} ligne${nbChangements > 1 ? 's' : ''} modifiée${nbChangements > 1 ? 's' : ''}`}
        </span>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={!tout} onChange={(e) => setTout(!e.target.checked)} />
          Seulement les changements
        </label>
      </div>
      <div className="max-h-[32rem] overflow-auto font-mono text-xs leading-relaxed" data-testid="yaml-diff">
        <div className="grid min-w-[640px] grid-cols-2">{rangees}</div>
      </div>
    </div>
  )
}

function Rangee({ l }: { l: LigneDiff }) {
  if (l.type === 'modif') {
    const p = partieModifiee(l.avant, l.apres)
    return (
      <>
        <Cote gauche n={l.nAvant} ton="suppr">
          {p.debut}
          <del className="rounded-sm bg-red/25 no-underline">{p.avant}</del>
          {p.fin}
        </Cote>
        <Cote n={l.nApres} ton="ajout">
          {p.debut}
          <ins className="rounded-sm bg-green/25 no-underline">{p.apres}</ins>
          {p.fin}
        </Cote>
      </>
    )
  }
  return (
    <Fragment>
      {l.type === 'ajout' ? <Cote gauche /> : <Cote gauche n={l.nAvant} ton={l.type === 'suppr' ? 'suppr' : undefined}>{l.type === 'suppr' ? <del className="no-underline">{l.avant}</del> : l.avant}</Cote>}
      {l.type === 'suppr' ? <Cote /> : <Cote n={l.nApres} ton={l.type === 'ajout' ? 'ajout' : undefined}>{l.type === 'ajout' ? <ins className="no-underline">{l.apres}</ins> : l.apres}</Cote>}
    </Fragment>
  )
}

function Cote({ n, ton, gauche, children }: { n?: number; ton?: 'ajout' | 'suppr'; gauche?: boolean; children?: ReactNode }) {
  return (
    <div
      className={cx(
        'flex min-w-0',
        gauche && 'border-r border-line',
        ton === 'suppr' && 'bg-red-soft text-ink',
        ton === 'ajout' && 'bg-green-soft text-ink',
        !ton && n === undefined && 'bg-surface-2/60',
        !ton && n !== undefined && 'text-ink-2',
      )}
    >
      <span className="w-10 shrink-0 select-none pr-2 text-right text-muted/70">{n ?? ''}</span>
      <span className="w-4 shrink-0 select-none text-muted">{ton === 'suppr' ? '−' : ton === 'ajout' ? '+' : ''}</span>
      <span className="min-w-0 flex-1 pr-3 break-all whitespace-pre-wrap">{children}</span>
    </div>
  )
}
