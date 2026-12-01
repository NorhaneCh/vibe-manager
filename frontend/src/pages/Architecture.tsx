import { useQuery } from '@tanstack/react-query'
import {
  Background,
  BackgroundVariant,
  Controls,
  getNodesBounds,
  getViewportForBounds,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { AnimatePresence, motion } from 'framer-motion'
import { toPng } from 'html-to-image'
import { AlertTriangle, Download, Network } from 'lucide-react'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProjectId } from '../components/ProjectLayout'
import { ChangeSign, cx, EmptyState, ErrorState, PageHeader, Select, Spinner } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { fullDate } from '../lib/format'
import { grouped, layered, NODE_H, NODE_W, type Positioned } from '../lib/layout'
import type { ArchiNode, ArchiView, NodeKind, ViewKey } from '../lib/types'

const VIEWS: { key: ViewKey; label: string; hint: string }[] = [
  { key: 'haut_niveau', label: 'Vue haut niveau', hint: 'Qui parle à qui' },
  { key: 'detaillee', label: 'Vue détaillée', hint: 'Fichiers par brique' },
  { key: 'physique', label: 'Vue physique', hint: 'Où tourne quoi' },
]

export const KIND: Record<NodeKind, { label: string; border: string; text: string; color: string }> = {
  plugin: { label: 'Plugin', border: 'border-violet', text: 'text-violet', color: 'var(--violet)' },
  frontend: { label: 'Front-end', border: 'border-primary', text: 'text-primary', color: 'var(--primary)' },
  backend: { label: 'Back-end', border: 'border-green', text: 'text-green', color: 'var(--green)' },
  data: { label: 'Données', border: 'border-orange', text: 'text-orange', color: 'var(--orange)' },
  external: { label: 'Externe / acteur', border: 'border-line-strong', text: 'text-muted', color: 'var(--muted)' },
}

type FlowData = { n: ArchiNode; selected: boolean }

const BrickNode = memo(({ data }: NodeProps<Node<FlowData>>) => {
  const k = KIND[data.n.kind]
  return (
    <div
      className={cx(
        'h-full w-full rounded-xl border-[1.5px] bg-surface px-3.5 py-2.5 text-left transition-shadow',
        k.border,
        data.selected ? 'shadow-pop ring-4 ring-primary/15' : 'shadow-card',
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-0 !bg-transparent" />
      <div className="truncate text-sm font-semibold text-ink">{data.n.label}</div>
      {data.n.sublabel && <div className={cx('truncate text-[11px]', k.text)}>{data.n.sublabel}</div>}
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-0 !bg-transparent" />
    </div>
  )
})

const GroupNode = memo(({ data }: NodeProps<Node<FlowData>>) => {
  const k = KIND[data.n.kind]
  return (
    <div className={cx('h-full w-full rounded-2xl border-[1.5px] border-dashed bg-surface/60', k.border, data.selected && 'ring-4 ring-primary/15')}>
      <div className={cx('px-3.5 pt-2.5 text-xs font-bold tracking-wide uppercase', k.text)}>{data.n.label}</div>
    </div>
  )
})

const nodeTypes = { brick: BrickNode, group: GroupNode }

function toFlow(view: ArchiView, viewKey: ViewKey, selected: string | null): { nodes: Node<FlowData>[]; edges: Edge[] } {
  const pos = viewKey === 'detaillee' ? grouped(view.nodes, view.edges) : layered(view.nodes, view.edges)
  // les groupes doivent précéder leurs enfants
  const ordered = [...view.nodes].sort((a, b) => Number(!!b.group) - Number(!!a.group))
  const nodes: Node<FlowData>[] = ordered.map((n) => {
    const p: Positioned = pos.get(n.id) ?? { id: n.id, x: 0, y: 0 }
    return {
      id: n.id,
      type: n.group ? 'group' : 'brick',
      position: { x: p.x, y: p.y },
      data: { n, selected: n.id === selected },
      parentId: n.parent && pos.has(n.parent) ? n.parent : undefined,
      extent: n.parent && pos.has(n.parent) ? 'parent' : undefined,
      style: { width: p.width ?? NODE_W, height: p.height ?? NODE_H },
      draggable: !n.parent,
    }
  })
  const kinds = new Map(view.nodes.map((n) => [n.id, n.kind]))
  const edges: Edge[] = view.edges.map((e) => {
    const color = KIND[kinds.get(e.source) ?? 'external'].color
    const hot = selected !== null && (e.source === selected || e.target === selected)
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label ?? undefined,
      type: 'smoothstep',
      animated: hot,
      style: { stroke: color, strokeWidth: hot ? 2 : 1.4, opacity: selected && !hot ? 0.35 : 1 },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
      labelBgPadding: [4, 2] as [number, number],
      labelBgBorderRadius: 4,
    }
  })
  return { nodes, edges }
}

export function Architecture() {
  return (
    <ReactFlowProvider>
      <ArchitectureInner />
    </ReactFlowProvider>
  )
}

function ArchitectureInner() {
  const id = useProjectId()
  const [params, setParams] = useSearchParams()
  const viewKey = (params.get('vue') as ViewKey) || 'haut_niveau'
  const sha = params.get('version') ?? undefined
  const [selected, setSelected] = useState<string | null>(null)
  const versions = useQuery({ queryKey: ['archi-versions', id], queryFn: () => api.architectureVersions(id) })
  const arch = useQuery({ queryKey: ['archi', id, sha], queryFn: () => api.architecture(id, sha) })
  const view = arch.data?.vues[viewKey]
  const flow = useMemo(() => (view ? toFlow(view, viewKey, selected) : null), [view, viewKey, selected])
  const selNode = view?.nodes.find((n) => n.id === selected) ?? null
  const { getNodes, setViewport } = useReactFlow()
  const canvasRef = useRef<HTMLDivElement>(null)

  // Sélection par défaut : premier nœud de la vue
  useEffect(() => {
    if (view && !view.nodes.some((n) => n.id === selected)) setSelected(view.nodes.find((n) => !n.parent)?.id ?? null)
  }, [view, selected])
  // Cadrage : tout le diagramme s'il tient à une taille lisible, sinon zoom lisible ancré à gauche (on fait défiler)
  useEffect(() => {
    const t = setTimeout(() => {
      const el = canvasRef.current
      const nodes = getNodes()
      if (!el || !nodes.length) return
      const b = getNodesBounds(nodes)
      const W = el.clientWidth
      const H = el.clientHeight
      const pad = 24
      const zoom = Math.min(1.1, Math.max(0.85, Math.min((W - 2 * pad) / b.width, (H - 2 * pad) / b.height)))
      const x = b.width * zoom + 2 * pad > W ? pad - b.x * zoom : (W - b.width * zoom) / 2 - b.x * zoom
      const y = b.height * zoom + 2 * pad > H ? pad - b.y * zoom : (H - b.height * zoom) / 2 - b.y * zoom
      setViewport({ x, y, zoom }, { duration: 250 })
    }, 60)
    return () => clearTimeout(t)
  }, [viewKey, arch.data, getNodes, setViewport])

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    next.set(k, v)
    setParams(next, { replace: true })
  }

  if (arch.isError && arch.error instanceof ApiError && arch.error.status === 404)
    return (
      <>
        <PageHeader title="Architecture" />
        <EmptyState icon={<Network className="size-5" />} title="Aucune architecture reçue">
          Lancez la compétence « architecture » puis « sync-hub » du plugin pour envoyer ARCHITECTURE.md et .vibe/architecture.json.
        </EmptyState>
      </>
    )

  return (
    <div>
      <PageHeader
        title="Architecture"
        subtitle="Générée par le plugin à partir du code (ARCHITECTURE.md). Cliquez une brique pour voir son détail."
        actions={
          <>
            <Select label="Version" value={sha ?? versions.data?.[0]?.short_sha ?? ''} onChange={(v) => setParam('version', v)}>
              {versions.data?.map((v, i) => (
                <option key={v.sha} value={v.short_sha}>
                  {v.short_sha} · {fullDate(v.committed_at)}
                  {i === 0 ? ' (actuelle)' : ''}
                </option>
              ))}
            </Select>
            <ExportButton filename={`architecture-${viewKey}-${arch.data?.commit.short_sha ?? ''}.png`} disabled={!flow} />
          </>
        }
      />
      <div role="tablist" aria-label="Vues du diagramme" className="mb-5 flex gap-1 border-b border-line">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            role="tab"
            aria-selected={viewKey === v.key}
            onClick={() => setParam('vue', v.key)}
            className={cx(
              'relative px-4 py-2.5 text-sm font-semibold transition-colors',
              viewKey === v.key ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {v.label}
            {viewKey === v.key && <motion.span layoutId="archi-tab" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary" />}
          </button>
        ))}
      </div>

      {arch.isPending ? (
        <Spinner />
      ) : arch.isError ? (
        <ErrorState error={arch.error} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="card p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-semibold">{VIEWS.find((v) => v.key === viewKey)!.label}</h2>
              <span className="text-xs text-muted">{VIEWS.find((v) => v.key === viewKey)!.hint}</span>
            </div>
            <div ref={canvasRef} className="h-[480px] overflow-hidden rounded-xl border border-line" data-testid="archi-canvas">
              {flow && (
                <ReactFlow
                  nodes={flow.nodes}
                  edges={flow.edges}
                  nodeTypes={nodeTypes}
                  onNodeClick={(_, n) => setSelected(n.id)}
                  onPaneClick={() => undefined}
                  minZoom={0.2}
                  proOptions={{ hideAttribution: true }}
                  nodesConnectable={false}
                >
                  <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} />
                  <Controls showInteractive={false} position="bottom-right" />
                </ReactFlow>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {(Object.keys(KIND) as NodeKind[]).map((k) => (
                <span key={k} className="flex items-center gap-1.5 text-xs text-ink-2">
                  <span className={cx('size-3 rounded-[4px] border-[1.5px]', KIND[k].border)} /> {KIND[k].label}
                </span>
              ))}
              {view?.tronque && <span className="text-xs text-orange">Vue limitée aux 120 premiers fichiers.</span>}
            </div>
          </div>

          <div className="space-y-5">
            <DetailPanel node={selNode} />
            <div className="card p-5">
              <h3 className="font-semibold">
                {arch.data.precedent ? (
                  <>
                    Changements depuis <span className="sha text-sm">{arch.data.precedent.short_sha}</span>
                  </>
                ) : (
                  'Première version'
                )}
              </h3>
              {arch.data.changements.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{arch.data.precedent ? 'Aucun changement de structure.' : 'Rien à comparer.'}</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {arch.data.changements.map((c, i) => (
                    <li key={i} className="flex items-center gap-2.5 text-sm">
                      <ChangeSign type={c.type} /> {c.texte}
                    </li>
                  ))}
                </ul>
              )}
              {arch.data.cycles.length > 0 && (
                <div className="mt-4 flex gap-2 rounded-xl bg-orange-soft p-3 text-xs text-orange">
                  <AlertTriangle className="size-4 shrink-0" />
                  Dépendances circulaires : {arch.data.cycles.map((c) => c.join(' ↔ ')).join(', ')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function DetailPanel({ node }: { node: ArchiNode | null }) {
  return (
    <div className="card p-5">
      <div className="text-xs text-muted">Brique sélectionnée</div>
      <AnimatePresence mode="wait">
        {node ? (
          <motion.div key={node.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h3 className={cx('mt-1 text-xl font-bold', KIND[node.kind].text === 'text-muted' ? 'text-ink' : KIND[node.kind].text)}>{node.label}</h3>
            {node.details.description && <p className="mt-2 text-sm leading-relaxed text-ink-2">{node.details.description}</p>}
            <Field label="Technologie">
              {node.details.technologies.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {node.details.technologies.map((t) => (
                    <span key={t} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium">
                      {t}
                    </span>
                  ))}
                </div>
              ) : (
                '—'
              )}
            </Field>
            <Field label="Fichiers principaux">
              {node.details.fichiers.length ? (
                <ul className="max-h-40 space-y-0.5 overflow-y-auto font-mono text-xs text-ink-2">
                  {node.details.fichiers.slice(0, 12).map((f) => (
                    <li key={f} className="truncate" title={f}>
                      {f}
                    </li>
                  ))}
                  {node.details.fichiers.length > 12 && <li className="text-muted">+ {node.details.fichiers.length - 12} autres</li>}
                </ul>
              ) : (
                '—'
              )}
            </Field>
            {!!node.details.fonctions?.length && (
              <Field label="Fonctions">
                <div className="font-mono text-xs text-ink-2">{node.details.fonctions.join(', ')}</div>
              </Field>
            )}
            <Field label="Besoins couverts">
              {node.details.besoins.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {node.details.besoins.map((b) => (
                    <span key={b} className="rounded-md bg-primary-soft px-2 py-0.5 font-mono text-xs text-primary">
                      {b}
                    </span>
                  ))}
                </div>
              ) : (
                '—'
              )}
            </Field>
          </motion.div>
        ) : (
          <p className="mt-2 text-sm text-muted">Cliquez une brique du diagramme.</p>
        )}
      </AnimatePresence>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-xs text-muted">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  )
}

/** Export PNG du diagramme complet (pas seulement la partie visible), avec le fond du thème courant. */
function ExportButton({ filename, disabled }: { filename: string; disabled: boolean }) {
  const { getNodes } = useReactFlow()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    const el = document.querySelector<HTMLElement>('.react-flow__viewport')
    if (!el) return
    setBusy(true)
    try {
      const bounds = getNodesBounds(getNodes())
      const width = Math.ceil(bounds.width + 120)
      const height = Math.ceil(bounds.height + 120)
      const vp = getViewportForBounds(bounds, width, height, 0.5, 2, 0.08)
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim()
      const url = await toPng(el, {
        backgroundColor: bg,
        width,
        height,
        pixelRatio: 2,
        style: { width: `${width}px`, height: `${height}px`, transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` },
      })
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
    } finally {
      setBusy(false)
    }
  }
  return (
    <button className="btn-outline" onClick={run} disabled={disabled || busy}>
      <Download className="size-4" /> {busy ? 'Export…' : 'Exporter (PNG)'}
    </button>
  )
}
