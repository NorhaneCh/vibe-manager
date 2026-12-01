import { describe, expect, it } from 'vitest'
import { coverageTone, formatValue, fullDate, initials, pct, shortName, timeAgo } from './format'

const NOW = new Date('2026-11-03T12:00:00Z')
const ago = (s: number) => new Date(NOW.getTime() - s * 1000).toISOString()

describe('timeAgo', () => {
  it.each([
    [30, "à l'instant"],
    [5 * 60, 'il y a 5 min'],
    [2 * 3600, 'il y a 2 h'],
    [86400, 'hier'],
    [3 * 86400, 'il y a 3 j'],
    [14 * 86400, 'il y a 2 sem.'],
    [31 * 86400, 'il y a 1 mois'],
  ])('%i s -> %s', (s, expected) => {
    expect(timeAgo(ago(s), NOW)).toBe(expected)
  })
  it('gère les valeurs absentes et les années', () => {
    expect(timeAgo(null)).toBe('—')
    expect(timeAgo(ago(800 * 86400), NOW)).toMatch(/an/)
  })
})

describe('coverageTone', () => {
  it('suit les seuils de la maquette', () => {
    expect(coverageTone(82)).toBe('primary')
    expect(coverageTone(80)).toBe('primary')
    expect(coverageTone(67)).toBe('violet')
    expect(coverageTone(38)).toBe('orange')
    expect(coverageTone(null)).toBe('muted')
  })
})

describe('mise en forme', () => {
  it('formate les pourcentages à la française', () => {
    expect(pct(82)).toBe('82 %')
    expect(pct(81.5, 1)).toBe('81,5 %')
    expect(pct(undefined)).toBe('—')
  })
  it('abrège les noms et calcule les initiales', () => {
    expect(shortName('Joran Monneron')).toBe('Joran M.')
    expect(shortName('Joran M.')).toBe('Joran M.')
    expect(shortName(null)).toBe('—')
    expect(initials('Joran Monneron')).toBe('JM')
    expect(initials(undefined)).toBe('?')
  })
  it('affiche les valeurs de champs de besoins', () => {
    expect(formatValue('en_cours')).toBe('En cours')
    expect(formatValue(['a', 'b'])).toBe('a · b')
    expect(formatValue([])).toBe('∅')
    expect(formatValue(null)).toBe('∅')
    expect(formatValue(3)).toBe('3')
  })
  it('formate les dates', () => {
    expect(fullDate('2026-11-03T10:00:00Z')).toBe('03/11/2026')
  })
})
