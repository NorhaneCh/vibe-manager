import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, FileCode2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useProjectId } from '../components/ProjectLayout'
import { Badge, ChangeSign, ErrorState, PageHeader, Select, Spinner } from '../components/ui'
import { api } from '../lib/api'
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
      <Link to="../besoins" relative="path" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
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
              {showYaml && (
                <div className="mb-5 grid gap-4 lg:grid-cols-2">
                  {[
                    [cmp.data.de, cmp.data.yaml_de],
                    [cmp.data.a, cmp.data.yaml_a],
                  ].map(([c, y]) => (
                    <div key={(c as { sha: string }).sha} className="card overflow-hidden">
                      <div className="border-b border-line px-4 py-2 text-xs text-muted">
                        besoins.yml @ <span className="sha">{(c as { short_sha: string }).short_sha}</span>
                      </div>
                      <pre className="max-h-96 overflow-auto p-4 font-mono text-xs leading-relaxed text-ink-2">{y as string}</pre>
                    </div>
                  ))}
                </div>
              )}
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
