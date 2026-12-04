import { describe, expect, it } from 'vitest'
import { diffLignes, lignesVisibles, partieModifiee } from './diffLignes'

describe('Comparaison ligne par ligne', () => {
  it('[B-009] aligne les lignes modifiées, ajoutées et supprimées', () => {
    const avant = 'id: B-015\nstatut: a_faire\npriorite: moyenne\nancienne: oui'
    const apres = 'id: B-015\nstatut: en_cours\npriorite: moyenne\nnouvelle: 1\nnouvelle: 2'
    expect(diffLignes(avant, apres).map((l) => l.type)).toEqual(['egal', 'modif', 'egal', 'modif', 'ajout'])
    expect(diffLignes('a\nb', 'a').map((l) => l.type)).toEqual(['egal', 'suppr'])
    expect(diffLignes('x\n', 'x').map((l) => l.type)).toEqual(['egal'])
  })

  it('[B-009] isole la partie qui change dans une ligne', () => {
    expect(partieModifiee('    statut: a_faire', '    statut: en_cours')).toEqual({ debut: '    statut: ', avant: 'a_faire', apres: 'en_cours', fin: '' })
    expect(partieModifiee('version: 3', 'version: 4')).toEqual({ debut: 'version: ', avant: '3', apres: '4', fin: '' })
  })

  it('[B-009] ne garde que les changements et 3 lignes autour', () => {
    const avant = Array.from({ length: 20 }, (_, i) => `l${i}`).join('\n')
    const apres = avant.replace('l10', 'L10')
    const v = lignesVisibles(diffLignes(avant, apres))
    expect(v.filter(Boolean)).toHaveLength(7)
    expect(v[7] && v[13] && !v[6] && !v[14]).toBe(true)
  })
})
