import { describe, expect, it } from 'vitest'
import { grouped, layered, NODE_W } from './layout'
import type { ArchiEdge, ArchiNode } from './types'

const node = (id: string, extra: Partial<ArchiNode> = {}): ArchiNode => ({
  id,
  label: id,
  sublabel: null,
  kind: 'external',
  parent: null,
  details: { description: null, technologies: [], fichiers: [], besoins: [] },
  ...extra,
})
const edge = (source: string, target: string): ArchiEdge => ({ id: `${source}->${target}`, source, target, label: null })

describe('layered', () => {
  it('place chaque nœud une colonne après ses prédécesseurs', () => {
    const pos = layered([node('a'), node('b'), node('c'), node('d')], [edge('a', 'b'), edge('b', 'c'), edge('a', 'c'), edge('a', 'd')])
    const col = (id: string) => pos.get(id)!.x / (pos.get('b')!.x || 1)
    expect(pos.get('a')!.x).toBe(0)
    expect(col('b')).toBe(1)
    expect(col('c')).toBe(2)
    expect(col('d')).toBe(1)
    expect(pos.get('b')!.y).not.toBe(pos.get('d')!.y)
  })
  it('supporte les cycles et les liens vers des nœuds inconnus', () => {
    const pos = layered([node('a'), node('b')], [edge('a', 'b'), edge('b', 'a'), edge('a', 'zzz')])
    expect(pos.size).toBe(2)
    expect(Number.isFinite(pos.get('a')!.x)).toBe(true)
  })
})

describe('grouped', () => {
  it('range les fichiers dans leur brique, briques ordonnées par dépendance', () => {
    const nodes = [
      node('brique:api', { group: true }),
      node('brique:front', { group: true }),
      node('front/a.ts', { parent: 'brique:front' }),
      node('front/b.ts', { parent: 'brique:front' }),
      node('api/x.py', { parent: 'brique:api' }),
    ]
    const pos = grouped(nodes, [edge('front/a.ts', 'api/x.py')])
    expect(pos.get('brique:front')!.x).toBeLessThan(pos.get('brique:api')!.x)
    expect(pos.get('front/b.ts')!.parent).toBe('brique:front')
    expect(pos.get('front/b.ts')!.y).toBeGreaterThan(pos.get('front/a.ts')!.y)
    expect(pos.get('brique:front')!.height).toBeGreaterThan(pos.get('brique:api')!.height!)
    expect(NODE_W).toBeGreaterThan(0)
  })
})
