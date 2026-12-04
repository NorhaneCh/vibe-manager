import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, PieChart as PieIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { axisProps, ChartTooltip, ClickableDot } from '../components/charts'
import { useProjectId } from '../components/ProjectLayout'
import { Badge, ChangeSign, cx, EmptyState, ErrorState, Kpi, KpiButton, PageHeader, ProgressBar, Segmented, Select, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { coverageTone, fullDate, pct, shortDate, toneBg, toneText } from '../lib/format'
import type { CoverageData, CoveragePoint, TestItem } from '../lib/types'

export const OBJECTIF = 80

export function Coverage() {
  const id = useProjectId()
  const [params, setParams] = useSearchParams()
  const timeline = useQuery({ queryKey: ['coverage-timeline', id], queryFn: () => api.coverageTimeline(id) })
  const last = timeline.data?.at(-1)
  const sha = params.get('commit') ?? last?.short_sha
  const cov = useQuery({ queryKey: ['coverage', id, sha], queryFn: () => api.coverage(id, sha), enabled: !!timeline.data })
  const select = (s: string) => setParams({ commit: s.slice(0, 7) }, { replace: true })
  const [filtre, setFiltre] = useState<Filtre>('tous')
  const voir = (cible: Filtre | 'briques') => {
    if (cible !== 'briques') setFiltre(cible)
    document.getElementById(cible === 'briques' ? 'couverture-briques' : 'liste-tests')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  if (timeline.isPending) return <Spinner />
  if (timeline.isError) return <ErrorState error={timeline.error} />
  if (timeline.data.length === 0)
    return (
      <>
        <PageHeader title="Coverage" />
        <EmptyState icon={<PieIcon className="size-5" />} title="Aucune couverture reçue">
          Lancez la compétence « coverage » puis « sync-hub » du plugin pour envoyer .vibe/coverage.json et .vibe/tests.json.
        </EmptyState>
      </>
    )

  const d = cov.data
  return (
    <div>
      <PageHeader
        title="Coverage"
        subtitle="Couverture et résultats des tests à chaque exécution. Cliquez un point ou choisissez une date."
        actions={
          <Select label="Date" value={sha ?? ''} onChange={select}>
            {[...timeline.data].reverse().map((p, i) => (
              <option key={p.sha} value={p.short_sha}>
                {fullDate(p.committed_at)} · {p.short_sha}
                {i === 0 ? ' (dernière)' : ''}
              </option>
            ))}
          </Select>
        }
      />
      {cov.isPending ? (
        <Spinner />
      ) : cov.isError || !d ? (
        <ErrorState error={cov.error} />
      ) : (
        <>
          <Kpis d={d} voir={voir} />
          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="card p-5">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-semibold">Couverture des lignes (%)</h2>
                <span className="text-xs text-muted">objectif {OBJECTIF} %</span>
              </div>
              <CoverageChart points={timeline.data} selected={d.commit.sha} onSelect={select} />
            </div>
            <TestsPanel d={d} />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <TestsPie d={d} />
            <Bricks d={d} />
          </div>
          <TestsList tests={d.tests_liste ?? []} filtre={filtre} onFiltre={setFiltre} />
        </>
      )}
    </div>
  )
}

function Kpis({ d, voir }: { d: CoverageData; voir: (cible: Filtre | 'briques') => void }) {
  const t = d.tests
  const share = (n: number) => (t?.total ? `${Math.round((n / t.total) * 100)} %` : '')
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      <KpiButton label="Voir la couverture par brique et par fichier" onClick={() => voir('briques')}>
        <Kpi
          label="Couverture des lignes"
          value={pct(d.global.taux)}
          tone={coverageTone(d.global.taux) === 'orange' ? 'orange' : coverageTone(d.global.taux) === 'violet' ? 'violet' : 'primary'}
          hint={d.global.delta !== null ? `${d.global.delta >= 0 ? '+' : ''}${String(d.global.delta).replace('.', ',')} pts` : undefined}
        />
      </KpiButton>
      <KpiButton label="Voir les tests qui passent" onClick={() => voir('passe')}>
        <Kpi label="Tests qui passent" value={t?.passe ?? '—'} tone="primary" hint={t ? `sur ${t.total}` : undefined} />
      </KpiButton>
      <KpiButton label="Voir les tests en échec" onClick={() => voir('echoue')}>
        <Kpi label="Tests en échec" value={t?.echoue ?? '—'} tone="orange" hint={t ? share(t.echoue) : undefined} />
      </KpiButton>
      <KpiButton label="Voir les tests non lancés" onClick={() => voir('non_lance')}>
        <Kpi label="Non lancés" value={t?.non_lance ?? '—'} hint={t ? share(t.non_lance) : undefined} />
      </KpiButton>
      <KpiButton label="Voir les régressions" onClick={() => voir('regression')}>
        <Kpi label="Régressions" value={d.regressions.length} tone={d.regressions.length ? 'red' : 'ink'} hint="depuis l'exécution précédente" />
      </KpiButton>
    </div>
  )
}

function CoverageChart({ points, selected, onSelect }: { points: CoveragePoint[]; selected: string; onSelect: (s: string) => void }) {
  const data = points.map((p) => ({ ...p, x: shortDate(p.committed_at) }))
  const sel = data.find((p) => p.sha === selected)
  return (
    <div className="h-80" data-testid="coverage-chart">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 320 }}>
        <LineChart data={data} margin={{ top: 24, right: 24, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--grid)" strokeDasharray="4 4" vertical={false} />
          <XAxis dataKey="x" {...axisProps} dy={6} padding={{ left: 20, right: 20 }} />
          <YAxis domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} {...axisProps} />
          <ReferenceLine
            y={OBJECTIF}
            stroke="var(--green)"
            strokeDasharray="6 4"
            label={{ value: `objectif ${OBJECTIF} %`, position: 'insideTopLeft', fill: 'var(--green)', fontSize: 11 }}
          />
          {sel && <ReferenceLine x={sel.x} stroke="var(--violet)" strokeDasharray="3 3" />}
          <Tooltip
            cursor={{ stroke: 'var(--border-strong)' }}
            content={
              <ChartTooltip
                render={(p: CoveragePoint) => (
                  <>
                    <div className="font-semibold">{pct(p.taux)}</div>
                    <div className="text-muted">
                      {fullDate(p.committed_at)} · <span className="sha">{p.short_sha}</span>
                    </div>
                  </>
                )}
              />
            }
          />
          <Line
            type="linear"
            dataKey="taux"
            stroke="var(--violet)"
            strokeWidth={2.25}
            isAnimationActive={false}
            activeDot={false}
            label={(props: { x?: number | string; y?: number | string; value?: unknown; index?: number }) => {
              const p = data[props.index ?? 0]
              const on = p?.sha === selected
              const x = Number(props.x ?? 0)
              const y = Number(props.y ?? 0)
              return (
                <g key={props.index}>
                  {on && <rect x={x - 22} y={y - 30} width={44} height={18} rx={9} fill="var(--violet)" />}
                  <text
                    x={x}
                    y={y - 17}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={600}
                    fill={on ? 'var(--surface)' : 'var(--violet)'}
                  >
                    {Math.round(Number(props.value ?? 0))} %
                  </text>
                </g>
              )
            }}
            dot={(props) => <ClickableDot key={props.payload.sha} {...props} selected={selected} color="var(--violet)" onSelect={onSelect} />}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function TestsPanel({ d }: { d: CoverageData }) {
  const regKeys = new Set(d.regressions.map((r) => `${r.fichier}::${r.nom}`))
  const changes = d.tests_modifies.filter((t) => !regKeys.has(`${t.fichier}::${t.nom}`))
  return (
    <div className="card p-5">
      <div className="text-xs text-muted">Tests modifiés à cette exécution</div>
      <div className="mt-0.5 font-semibold">
        {fullDate(d.commit.committed_at)} <span className="sha">{d.commit.short_sha}</span>
      </div>
      <ul className="mt-4 max-h-[24rem] space-y-2 overflow-y-auto pr-1">
        {d.regressions.map((r) => (
          <li key={`r-${r.fichier}-${r.nom}`} className="rounded-xl border border-orange/40 bg-orange-soft px-3.5 py-2.5 text-sm">
            <div className="font-semibold text-orange">Régression</div>
            <div className="text-ink-2">
              <span className="font-mono text-xs">{r.nom}</span>
              {r.besoins.length > 0 && <> ({r.besoins.join(', ')})</>} passait
              {r.passait_au_commit && (
                <>
                  {' '}
                  au commit <span className="sha">{r.passait_au_commit.slice(0, 7)}</span>
                </>
              )}{' '}
              et échoue depuis <span className="sha">{d.commit.short_sha}</span>.
            </div>
          </li>
        ))}
        {changes.map((t) => (
          <li key={`${t.fichier}-${t.nom}`} className="flex items-start gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
            <ChangeSign type={t.changement ?? 'modification'} />
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium text-ink">{t.nom}</div>
              <div className="text-[11px] text-muted">
                {t.besoins.join(', ') || t.fichier}
                {t.changement === 'modification' && t.etat_avant && ` · ${ETAT[t.etat_avant]} → ${ETAT[t.etat]}`}
              </div>
            </div>
          </li>
        ))}
        {d.regressions.length + changes.length === 0 && <li className="text-sm text-muted">Aucun test ajouté ni modifié.</li>}
      </ul>
    </div>
  )
}

const ETAT = { passe: 'passe', echoue: 'échoue', ignore: 'ignoré', non_lance: 'non lancé' } as const

function TestsPie({ d }: { d: CoverageData }) {
  const t = d.tests
  if (!t || !t.total)
    return (
      <div className="card p-5">
        <h2 className="font-semibold">Tests au {fullDate(d.commit.committed_at)}</h2>
        <p className="mt-3 text-sm text-muted">Aucun résultat de tests pour cette exécution.</p>
      </div>
    )
  const parts = [
    { name: 'tests qui passent', value: t.passe, color: 'var(--primary)', cls: 'bg-primary' },
    { name: 'tests qui ne passent pas', value: t.echoue, color: 'var(--orange)', cls: 'bg-orange' },
    { name: 'non lancés', value: t.non_lance, color: 'var(--gray-mark)', cls: 'bg-[var(--gray-mark)]' },
  ]
  return (
    <div className="card p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Tests au {fullDate(d.commit.committed_at)}</h2>
        <span className="text-xs text-muted">{t.total} tests</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-6">
        <div className="size-48" data-testid="tests-pie">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 192, height: 192 }}>
            <PieChart>
              <Pie data={parts} dataKey="value" nameKey="name" innerRadius={0} outerRadius="96%" startAngle={90} endAngle={-270} stroke="var(--surface)" strokeWidth={2} animationDuration={600}>
                {parts.map((p) => (
                  <Cell key={p.name} fill={p.color} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip render={(p: { name: string; value: number }) => `${p.value} ${p.name}`} />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="space-y-3">
          {parts.map((p) => (
            <li key={p.name} className="flex items-start gap-3">
              <span className={cx('mt-1.5 size-3.5 rounded-[4px]', p.cls)} />
              <div>
                <div className="text-xl font-bold tabular-nums">{Math.round((p.value / t.total) * 100)} %</div>
                <div className="text-xs text-muted">
                  {p.value} {p.name}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Bricks({ d }: { d: CoverageData }) {
  const [ouverte, setOuverte] = useState<string | null>(null)
  return (
    <div id="couverture-briques" className="card scroll-mt-24 p-5">
      <h2 className="font-semibold">Couverture par brique</h2>
      {d.briques.length === 0 && <p className="mt-3 text-sm text-muted">Pas de détail par brique.</p>}
      <ul className="mt-3 space-y-1">
        {d.briques.map((b, i) => {
          const tone = coverageTone(b.taux)
          const fichiers = d.fichiers.filter((f) => f.brique === b.nom).sort((x, y) => x.taux - y.taux)
          const ouvert = ouverte === b.nom
          return (
            <motion.li key={b.nom} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }}>
              <button
                type="button"
                aria-expanded={ouvert}
                onClick={() => setOuverte(ouvert ? null : b.nom)}
                className="w-full rounded-lg px-2 py-2 text-left hover:bg-surface-2"
              >
                <div className="mb-1.5 flex items-center gap-2 text-sm">
                  <ChevronRight className={cx('size-4 shrink-0 text-muted transition-transform', ouvert && 'rotate-90')} />
                  <span className="flex-1">{b.nom}</span>
                  <span className={cx('font-semibold tabular-nums', toneText[tone])}>{pct(b.taux)}</span>
                </div>
                <ProgressBar value={b.taux} tone={toneBg[tone]} />
              </button>
              <AnimatePresence initial={false}>
                {ouvert && (
                  <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden pl-8 pr-2">
                    {fichiers.length === 0 && <li className="py-1.5 text-xs text-muted">Pas de détail par fichier.</li>}
                    {fichiers.map((f) => (
                      <li key={f.chemin} className="flex justify-between gap-3 py-1 text-xs">
                        <span className="truncate font-mono text-ink-2">{f.chemin}</span>
                        <span className={cx('font-semibold tabular-nums', toneText[coverageTone(f.taux)])}>{pct(f.taux)}</span>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </motion.li>
          )
        })}
      </ul>
      {d.besoins_sans_test.length > 0 && (
        <p className="mt-5 text-xs text-muted">
          Besoins faits ou en cours sans test : <span className="font-mono text-orange">{d.besoins_sans_test.join(', ')}</span>
        </p>
      )}
    </div>
  )
}

type Filtre = 'tous' | 'passe' | 'echoue' | 'regression' | 'non_lance'

const FILTRES: { value: Filtre; label: string; garde: (t: TestItem) => boolean }[] = [
  { value: 'tous', label: 'Tous', garde: () => true },
  { value: 'passe', label: 'Passent', garde: (t) => t.etat === 'passe' },
  { value: 'echoue', label: 'En échec', garde: (t) => t.etat === 'echoue' },
  { value: 'regression', label: 'Régressions', garde: (t) => !!t.regression },
  { value: 'non_lance', label: 'Non lancés', garde: (t) => t.etat === 'non_lance' || t.etat === 'ignore' },
]

const ETAT_BADGE = {
  passe: { tone: 'primary', label: 'Passe' },
  echoue: { tone: 'orange', label: 'Échoue' },
  non_lance: { tone: 'muted', label: 'Non lancé' },
  ignore: { tone: 'muted', label: 'Non lancé' },
} as const

/** Liste des tests de l'exécution, filtrable par état comme la liste des besoins. */
export function TestsList({ tests, filtre: f, onFiltre }: { tests: TestItem[]; filtre?: Filtre; onFiltre?: (f: Filtre) => void }) {
  const [interne, setInterne] = useState<Filtre>('tous')
  const filtre = f ?? interne
  const setFiltre = onFiltre ?? setInterne
  const [ouvert, setOuvert] = useState<string | null>(null)
  const garde = FILTRES.find((f) => f.value === filtre)!.garde
  const liste = useMemo(() => tests.filter(garde), [tests, garde])

  return (
    <div id="liste-tests" className="card mt-5 scroll-mt-24 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Liste des tests</h2>
        <Segmented
          label="État des tests"
          value={filtre}
          onChange={setFiltre}
          options={FILTRES.map((f) => ({
            value: f.value,
            label: (
              <>
                {f.label} <Compte n={tests.filter(f.garde).length} />
              </>
            ),
          }))}
        />
      </div>
      {tests.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          Aucun test reçu pour cette exécution. Seuls les tests reliés à un besoin (<span className="font-mono">@pytest.mark.besoin("B-001")</span> ou{' '}
          <span className="font-mono">[B-001]</span> dans le titre) sont envoyés par le plugin.
        </p>
      ) : liste.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{filtre === 'regression' ? 'Aucune régression : rien ne s\'est cassé.' : 'Aucun test avec cet état.'}</p>
      ) : (
        <ul className="max-h-[32rem] divide-y divide-line overflow-y-auto">
          {liste.map((t) => {
            const cle = `${t.fichier}::${t.nom}`
            return <TestRow key={cle} t={t} ouvert={ouvert === cle} onToggle={() => setOuvert(ouvert === cle ? null : cle)} />
          })}
        </ul>
      )}
    </div>
  )
}

function Compte({ n }: { n: number }) {
  return <span className="rounded-full bg-surface-2 px-1.5 text-[11px] text-muted tabular-nums">{n}</span>
}

function TestRow({ t, ouvert, onToggle }: { t: TestItem; ouvert: boolean; onToggle: () => void }) {
  const b = ETAT_BADGE[t.etat]
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={ouvert} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-surface-2">
        <ChevronRight className={cx('size-4 shrink-0 text-muted transition-transform', ouvert && 'rotate-90')} />
        <span className="w-14 shrink-0 font-mono text-xs text-muted">{t.besoins[0] ?? '—'}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs font-medium">{t.nom}</span>
        <span className="hidden max-w-[35%] truncate text-xs text-muted sm:inline">{t.fichier}</span>
        {t.regression && <Badge tone="red">Régression</Badge>}
        <Badge tone={b.tone}>{b.label}</Badge>
      </button>
      <AnimatePresence initial={false}>
        {ouvert && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="flex flex-wrap gap-x-4 gap-y-1 pb-3 pl-[5.25rem] pr-2 text-xs text-muted">
              <span>
                Fichier : <span className="font-mono text-ink-2">{t.fichier}</span>
              </span>
              <span>Besoins : {t.besoins.join(', ') || 'aucun'}</span>
              {t.regression && t.passait_au_commit && (
                <span className="text-orange">
                  Passait au commit <span className="sha">{t.passait_au_commit.slice(0, 7)}</span>
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}
