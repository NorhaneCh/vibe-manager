import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, ChevronRight, GitCompare, ListChecks } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { axisProps, ChartTooltip, ClickableDot } from '../components/charts'
import { useProjectId } from '../components/ProjectLayout'
import { Badge, ChangeSign, cx, EmptyState, ErrorState, Kpi, PageHeader, Segmented, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { fullDate, shortDate, shortName } from '../lib/format'
import type { Besoin, BesoinsPoint, StatutBesoin } from '../lib/types'

type Periode = 'tout' | '30' | '7'
type Filtre = 'restants' | StatutBesoin | 'tous'

export function Besoins() {
  const id = useProjectId()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [periode, setPeriode] = useState<Periode>('tout')
  const [filtre, setFiltre] = useState<Filtre>('restants')
  const voir = (f: Filtre) => {
    setFiltre(f)
    document.getElementById('liste-besoins')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }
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
            <KpiButton label="Voir tous les besoins" onClick={() => voir('tous')}>
              <Kpi label="Besoins actifs" value={kpis.actifs} hint={kpis.delta_semaine ? `${kpis.delta_semaine > 0 ? '+' : ''}${kpis.delta_semaine} cette semaine` : undefined} />
            </KpiButton>
            <KpiButton label="Voir les besoins faits" onClick={() => voir('fait')}>
              <Kpi label="Faits" value={kpis.fait} tone="primary" hint={share(kpis.fait)} />
            </KpiButton>
            <KpiButton label="Voir les besoins en cours" onClick={() => voir('en_cours')}>
              <Kpi label="En cours" value={kpis.en_cours} tone="violet" hint={share(kpis.en_cours)} />
            </KpiButton>
            <KpiButton label="Voir les besoins à faire" onClick={() => voir('a_faire')}>
              <Kpi label="À faire" value={kpis.a_faire} tone="orange" hint={share(kpis.a_faire)} />
            </KpiButton>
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

          {selected && <BesoinsList projectId={id} sha={selected} filtre={filtre} onFiltre={setFiltre} />}

          <History points={timeline.data.points} selected={selected} onSelect={select} />
        </>
      )}
    </div>
  )
}

function KpiButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="rounded-2xl text-left transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
      {children}
    </button>
  )
}

const STATUT: Record<StatutBesoin, { label: string; tone: 'primary' | 'violet' | 'orange' | 'muted' }> = {
  en_cours: { label: 'En cours', tone: 'violet' },
  a_faire: { label: 'À faire', tone: 'orange' },
  fait: { label: 'Fait', tone: 'primary' },
  abandonne: { label: 'Abandonné', tone: 'muted' },
}
const ORDRE_STATUT: StatutBesoin[] = ['en_cours', 'a_faire', 'fait', 'abandonne']
const ORDRE_PRIORITE = { haute: 0, moyenne: 1, basse: 2 }

/** Besoins du commit sélectionné, filtrés par statut : ce qui reste à faire d'abord. */
function BesoinsList({ projectId, sha, filtre, onFiltre }: { projectId: number; sha: string; filtre: Filtre; onFiltre: (f: Filtre) => void }) {
  const q = useQuery({ queryKey: ['besoins-commit', projectId, sha], queryFn: () => api.besoinsCommit(projectId, sha) })
  const [ouvert, setOuvert] = useState<string | null>(null)
  const tous = q.data?.besoins ?? []
  const nb = (f: Filtre) => tous.filter((b) => garde(b, f)).length
  const liste = tous
    .filter((b) => garde(b, filtre))
    .sort((a, b) => ORDRE_STATUT.indexOf(a.statut) - ORDRE_STATUT.indexOf(b.statut) || ORDRE_PRIORITE[a.priorite] - ORDRE_PRIORITE[b.priorite] || a.id.localeCompare(b.id))

  return (
    <div id="liste-besoins" className="card mt-5 scroll-mt-24 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Liste des besoins</h2>
        <Segmented
          label="Statut des besoins"
          value={filtre}
          onChange={onFiltre}
          options={[
            { value: 'restants', label: <>Restants <Compte n={nb('restants')} /></> },
            { value: 'en_cours', label: <>En cours <Compte n={nb('en_cours')} /></> },
            { value: 'a_faire', label: <>À faire <Compte n={nb('a_faire')} /></> },
            { value: 'fait', label: <>Faits <Compte n={nb('fait')} /></> },
            { value: 'tous', label: <>Tous <Compte n={nb('tous')} /></> },
          ]}
        />
      </div>
      {q.isPending ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorState error={q.error} />
      ) : liste.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{filtre === 'restants' ? 'Tout est fait : aucun besoin à faire ni en cours.' : 'Aucun besoin avec ce statut.'}</p>
      ) : (
        <ul className="divide-y divide-line">
          {liste.map((b) => (
            <BesoinRow key={b.id} b={b} ouvert={ouvert === b.id} onToggle={() => setOuvert(ouvert === b.id ? null : b.id)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function garde(b: Besoin, f: Filtre) {
  if (f === 'tous') return true
  if (f === 'restants') return b.statut === 'a_faire' || b.statut === 'en_cours'
  return b.statut === f
}

function Compte({ n }: { n: number }) {
  return <span className="rounded-full bg-surface-2 px-1.5 text-[11px] text-muted tabular-nums">{n}</span>
}

function BesoinRow({ b, ouvert, onToggle }: { b: Besoin; ouvert: boolean; onToggle: () => void }) {
  const st = STATUT[b.statut]
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={ouvert} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-surface-2">
        <ChevronRight className={cx('size-4 shrink-0 text-muted transition-transform', ouvert && 'rotate-90')} />
        <span className="w-14 shrink-0 font-mono text-xs text-muted">{b.id}</span>
        <span className={cx('min-w-0 flex-1 truncate text-sm font-medium', b.statut === 'abandonne' && 'text-muted line-through')}>{b.titre}</span>
        <span className="hidden text-xs text-muted sm:inline">{b.brique}</span>
        {b.priorite === 'haute' && <Badge tone="red">Haute</Badge>}
        <Badge tone={st.tone}>{st.label}</Badge>
      </button>
      <AnimatePresence initial={false}>
        {ouvert && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="pb-3 pl-[5.25rem] pr-2 text-sm text-ink-2">
              {b.description && <p className="mb-2">{b.description}</p>}
              <div className="text-xs font-semibold text-muted">Critères d'acceptation</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {b.criteres.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span>Priorité : {b.priorite}</span>
                <span>Brique : {b.brique}</span>
                {!!b.depend_de?.length && <span>Dépend de : {b.depend_de.join(', ')}</span>}
                {b.origine && <span>Origine : {b.origine}</span>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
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
