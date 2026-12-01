import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, GitCompare, ListChecks } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { axisProps, ChartTooltip, ClickableDot } from '../components/charts'
import { useProjectId } from '../components/ProjectLayout'
import { Badge, ChangeSign, cx, EmptyState, ErrorState, Kpi, PageHeader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { fullDate, shortDate, shortName } from '../lib/format'
import type { BesoinsPoint } from '../lib/types'

type Periode = 'tout' | '30' | '7'

export function Besoins() {
  const id = useProjectId()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [periode, setPeriode] = useState<Periode>('tout')
  const timeline = useQuery({ queryKey: ['besoins-timeline', id], queryFn: () => api.besoinsTimeline(id) })

  const points = useMemo(() => {
    const all = timeline.data?.points ?? []
    if (periode === 'tout') return all
    const min = Date.now() - Number(periode) * 86400_000
    return all.filter((p) => new Date(p.committed_at).getTime() >= min)
  }, [timeline.data, periode])

  const wanted = params.get('commit')
  const selected =
    (wanted && timeline.data?.points.find((p) => p.sha.startsWith(wanted))?.sha) || timeline.data?.points.at(-1)?.sha || null
  const select = (sha: string) => setParams({ commit: sha.slice(0, 7) }, { replace: true })

  if (timeline.isPending) return <Spinner />
  if (timeline.isError) return <ErrorState error={timeline.error} />
  const { kpis } = timeline.data
  const share = (n: number) => (kpis.actifs ? `${Math.round((n / kpis.actifs) * 100)} %` : '')

  return (
    <div>
      <PageHeader
        title="Besoins"
        subtitle="Évolution de besoins.yml, commit par commit. Cliquez un point pour voir ce qui a changé."
        actions={
          <>
            <select
              aria-label="Période"
              className="btn-outline cursor-pointer appearance-none pr-4"
              value={periode}
              onChange={(e) => setPeriode(e.target.value as Periode)}
            >
              <option value="tout">Période : depuis le début</option>
              <option value="30">Période : 30 derniers jours</option>
              <option value="7">Période : 7 derniers jours</option>
            </select>
            <button className="btn-outline" onClick={() => navigate('comparer')} disabled={timeline.data.points.length < 2}>
              <GitCompare className="size-4" /> Comparer deux versions
            </button>
          </>
        }
      />

      {timeline.data.points.length === 0 ? (
        <EmptyState icon={<ListChecks className="size-5" />} title="Aucun fichier de besoins reçu">
          Lancez la compétence « besoins » puis « sync-hub » du plugin Vibe Manager pour envoyer besoins.yml.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Kpi label="Besoins actifs" value={kpis.actifs} hint={kpis.delta_semaine ? `${kpis.delta_semaine > 0 ? '+' : ''}${kpis.delta_semaine} cette semaine` : undefined} />
            <Kpi label="Faits" value={kpis.fait} tone="primary" hint={share(kpis.fait)} />
            <Kpi label="En cours" value={kpis.en_cours} tone="violet" hint={share(kpis.en_cours)} />
            <Kpi label="À faire" value={kpis.a_faire} tone="orange" hint={share(kpis.a_faire)} />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="card p-5">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">Nombre de besoins par commit</h2>
                <span className="text-xs text-muted">{timeline.data.points.length} commits ont modifié besoins.yml</span>
              </div>
              <BesoinsChart points={points} selected={selected} onSelect={select} />
            </div>
            {selected && <CommitPanel projectId={id} sha={selected} />}
          </div>

          <History points={timeline.data.points} selected={selected} onSelect={select} />
        </>
      )}
    </div>
  )
}

function BesoinsChart({ points, selected, onSelect }: { points: BesoinsPoint[]; selected: string | null; onSelect: (s: string) => void }) {
  const data = points.map((p) => ({ ...p, x: shortDate(p.committed_at) }))
  const sel = data.find((d) => d.sha === selected)
  if (!data.length) return <div className="py-20 text-center text-sm text-muted">Aucun commit sur cette période.</div>
  return (
    <div className="h-80" data-testid="besoins-chart">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 320 }}>
        <AreaChart data={data} margin={{ top: 16, right: 16, bottom: 0, left: -16 }}>
          <defs>
            <linearGradient id="besoinsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--grid)" strokeDasharray="4 4" vertical={false} />
          <XAxis dataKey="x" {...axisProps} dy={6} padding={{ left: 20, right: 20 }} />
          <YAxis allowDecimals={false} {...axisProps} />
          {sel && <ReferenceLine x={sel.x} stroke="var(--primary)" strokeDasharray="3 3" />}
          <Tooltip
            cursor={{ stroke: 'var(--border-strong)' }}
            content={
              <ChartTooltip
                render={(p: BesoinsPoint) => (
                  <>
                    <div className="font-semibold">
                      <span className="sha">{p.short_sha}</span> · {p.count} besoins
                    </div>
                    <div className="text-muted">
                      {fullDate(p.committed_at)} · {shortName(p.author)}
                    </div>
                  </>
                )}
              />
            }
          />
          <Area
            type="linear"
            dataKey="count"
            stroke="var(--primary)"
            strokeWidth={2.25}
            fill="url(#besoinsFill)"
            isAnimationActive={false}
            dot={(props) => <ClickableDot key={props.payload.sha} {...props} selected={selected} color="var(--primary)" onSelect={onSelect} />}
            activeDot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function CommitPanel({ projectId, sha }: { projectId: number; sha: string }) {
  const q = useQuery({ queryKey: ['besoins-commit', projectId, sha], queryFn: () => api.besoinsCommit(projectId, sha) })
  return (
    <div className="card p-5">
      <div className="text-xs text-muted">Commit sélectionné</div>
      {q.isPending ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState error={q.error} />
      ) : (
        <AnimatePresence mode="wait">
          <motion.div key={sha} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
            <div className="mt-0.5 text-sm">
              <span className="sha text-base font-semibold">{q.data.commit.short_sha}</span>{' '}
              <span className="text-muted">
                {fullDate(q.data.commit.committed_at)} · {shortName(q.data.commit.author)}
              </span>
            </div>
            <div className="mt-1 text-sm text-ink-2">{q.data.count} besoins après ce commit</div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge tone="green">+ {q.data.diff.ajoutes.length} ajoutés</Badge>
              <Badge tone="violet">~ {q.data.diff.modifies.length} modifiés</Badge>
              <Badge tone="orange">− {q.data.diff.supprimes.length} supprimés</Badge>
            </div>
            <ul className="mt-4 max-h-[22rem] space-y-2 overflow-y-auto pr-1">
              {[
                ...q.data.diff.ajoutes.map((b) => ({ b, t: 'ajout' as const })),
                ...q.data.diff.modifies.map((b) => ({ b, t: 'modification' as const })),
                ...q.data.diff.supprimes.map((b) => ({ b, t: 'suppression' as const })),
              ].map(({ b, t }) => (
                <li key={`${t}-${b.id}`} className="flex items-start gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
                  <ChangeSign type={t} />
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-muted">{b.id}</div>
                    <div className={cx('text-sm font-medium', t === 'suppression' && 'line-through decoration-orange/60')}>{b.titre}</div>
                  </div>
                </li>
              ))}
            </ul>
            {q.data.precedent && (
              <Link
                to={`comparer?de=${q.data.precedent.short_sha}&a=${q.data.commit.short_sha}`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Voir le diff complet de besoins.yml <ArrowRight className="size-3.5" />
              </Link>
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  )
}

function History({ points, selected, onSelect }: { points: BesoinsPoint[]; selected: string | null; onSelect: (s: string) => void }) {
  return (
    <div className="card mt-5 p-5">
      <h2 className="mb-3 font-semibold">Historique des commits</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] table-fixed text-sm">
          <colgroup>
            <col className="w-28" />
            <col className="w-24" />
            <col className="w-32" />
            <col />
            <col className="w-12" />
            <col className="w-12" />
            <col className="w-14" />
          </colgroup>
          <thead className="sr-only">
            <tr>
              <th>Date</th>
              <th>Commit</th>
              <th>Auteur</th>
              <th>Besoins concernés</th>
              <th>Ajoutés</th>
              <th>Modifiés</th>
              <th>Supprimés</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr
                key={p.sha}
                onClick={() => onSelect(p.sha)}
                aria-selected={p.sha === selected}
                className={cx(
                  'cursor-pointer border-b border-line last:border-0 transition-colors',
                  p.sha === selected ? 'bg-primary-soft' : 'hover:bg-surface-2',
                )}
              >
                <td className="rounded-l-lg px-3 py-2.5 whitespace-nowrap text-muted tabular-nums">{fullDate(p.committed_at)}</td>
                <td className="px-3 py-2.5">
                  <span className="sha">{p.short_sha}</span>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">{shortName(p.author)}</td>
                <td className="truncate px-3 py-2.5 text-ink-2" title={p.titres.join(' · ')}>
                  {p.titres.join(' · ') || p.message}
                </td>
                <td className="px-1 py-2.5 text-right text-xs font-semibold text-green tabular-nums">+{p.ajoutes}</td>
                <td className="px-1 py-2.5 text-right text-xs font-semibold text-violet tabular-nums">~{p.modifies}</td>
                <td className="rounded-r-lg px-3 py-2.5 text-right text-xs font-semibold text-orange tabular-nums">−{p.supprimes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
