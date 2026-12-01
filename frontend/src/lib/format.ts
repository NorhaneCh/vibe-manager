const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })

/** « il y a 2 h », « hier », « il y a 3 sem. » */
export function timeAgo(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '—'
  const diff = (new Date(iso).getTime() - now.getTime()) / 1000
  const abs = Math.abs(diff)
  if (abs < 60) return "à l'instant"
  if (abs < 3600) return `il y a ${Math.round(abs / 60)} min`
  if (abs < 86400) return `il y a ${Math.round(abs / 3600)} h`
  const days = Math.round(abs / 86400)
  if (days === 1) return 'hier'
  if (days < 7) return `il y a ${days} j`
  if (days < 30) return `il y a ${Math.round(days / 7)} sem.`
  if (days < 365) return `il y a ${Math.round(days / 30)} mois`
  return rtf.format(Math.round(diff / (86400 * 365)), 'year')
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
}

export function fullDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function pct(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined) return '—'
  return `${n.toFixed(digits).replace('.', ',')} %`
}

/** Couleur sémantique d'un taux de couverture : ≥ 80 bleu, ≥ 50 violet, sinon orange. */
export function coverageTone(n: number | null | undefined): 'primary' | 'violet' | 'orange' | 'muted' {
  if (n === null || n === undefined) return 'muted'
  if (n >= 80) return 'primary'
  if (n >= 50) return 'violet'
  return 'orange'
}

export const toneText = {
  primary: 'text-primary',
  violet: 'text-violet',
  orange: 'text-orange',
  muted: 'text-muted',
} as const

export const toneBg = {
  primary: 'bg-primary',
  violet: 'bg-violet',
  orange: 'bg-orange',
  muted: 'bg-line-strong',
} as const

export function initials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

/** Abrège « Joran Monneron » en « Joran M. » */
export function shortName(name: string | null | undefined): string {
  if (!name) return '—'
  const [first, last] = name.split(/\s+/)
  return last && !last.endsWith('.') ? `${first} ${last[0]}.` : name
}

export const STATUT_LABEL = { a_faire: 'À faire', en_cours: 'En cours', fait: 'Fait', abandonne: 'Abandonné' } as const

export function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '∅'
  if (Array.isArray(v)) return v.length ? v.join(' · ') : '∅'
  if (typeof v === 'string' && v in STATUT_LABEL) return STATUT_LABEL[v as keyof typeof STATUT_LABEL]
  return String(v)
}
