import type { ArchiEdge, ArchiNode } from './types'

export const NODE_W = 190
export const NODE_H = 64
const GAP_X = 80
const GAP_Y = 46

export interface Positioned {
  id: string
  x: number
  y: number
  width?: number
  height?: number
  parent?: string
}

/**
 * Disposition en couches de gauche à droite (style « qui parle à qui ») :
 * chaque nœud est placé une colonne après le plus éloigné de ses prédécesseurs.
 * Les cycles sont tolérés (une arête qui revient en arrière est ignorée pour le rang).
 */
export function layered(nodes: ArchiNode[], edges: ArchiEdge[]): Map<string, Positioned> {
  const ids = new Set(nodes.map((n) => n.id))
  const preds = new Map<string, string[]>(nodes.map((n) => [n.id, []]))
  for (const e of edges) if (ids.has(e.source) && ids.has(e.target) && e.source !== e.target) preds.get(e.target)!.push(e.source)

  const rank = new Map<string, number>()
  const visiting = new Set<string>()
  const visit = (id: string): number => {
    if (rank.has(id)) return rank.get(id)!
    if (visiting.has(id)) return 0 // cycle
    visiting.add(id)
    const r = Math.max(-1, ...preds.get(id)!.map(visit)) + 1
    visiting.delete(id)
    rank.set(id, r)
    return r
  }
  nodes.forEach((n) => visit(n.id))

  const cols = new Map<number, string[]>()
  for (const n of nodes) {
    const r = rank.get(n.id)!
    cols.set(r, [...(cols.get(r) ?? []), n.id])
  }
  const tallest = Math.max(...[...cols.values()].map((c) => c.length))
  const out = new Map<string, Positioned>()
  for (const [r, col] of cols) {
    const offset = ((tallest - col.length) * (NODE_H + GAP_Y)) / 2
    col.forEach((id, i) => out.set(id, { id, x: r * (NODE_W + GAP_X), y: offset + i * (NODE_H + GAP_Y) }))
  }
  return out
}

const FILE_W = 190
const FILE_H = 46
const PAD = 14
const HEAD = 40

/**
 * Vue détaillée : une colonne par brique (nœud « groupe »), fichiers empilés à l'intérieur.
 * Les briques sont ordonnées comme dans la vue en couches.
 */
export function grouped(nodes: ArchiNode[], edges: ArchiEdge[]): Map<string, Positioned> {
  const groups = nodes.filter((n) => n.group)
  const children = (g: string) => nodes.filter((n) => n.parent === g)
  // ordre des briques : couches calculées sur les liens entre fichiers ramenés aux briques
  const parentOf = new Map(nodes.map((n) => [n.id, n.parent]))
  const groupEdges: ArchiEdge[] = edges
    .map((e) => ({ ...e, source: parentOf.get(e.source) ?? e.source, target: parentOf.get(e.target) ?? e.target }))
    .filter((e) => e.source !== e.target)
  const order = layered(groups, groupEdges)
  const sorted = [...groups].sort((a, b) => order.get(a.id)!.x - order.get(b.id)!.x || order.get(a.id)!.y - order.get(b.id)!.y)

  const out = new Map<string, Positioned>()
  const colY = new Map<number, number>()
  for (const g of sorted) {
    const kids = children(g.id)
    const h = HEAD + kids.length * (FILE_H + 10) + PAD
    const col = order.get(g.id)!.x
    const y = colY.get(col) ?? 0
    const gx = (col / (NODE_W + GAP_X)) * (FILE_W + 2 * PAD + 70)
    out.set(g.id, { id: g.id, x: gx, y, width: FILE_W + 2 * PAD, height: h })
    kids.forEach((k, i) => out.set(k.id, { id: k.id, x: PAD, y: HEAD + i * (FILE_H + 10), parent: g.id, width: FILE_W, height: FILE_H }))
    colY.set(col, y + h + 40)
  }
  return out
}
