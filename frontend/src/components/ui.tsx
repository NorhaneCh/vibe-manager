import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

type Tone = 'primary' | 'violet' | 'orange' | 'green' | 'red' | 'muted'

const BADGE: Record<Tone, string> = {
  primary: 'bg-primary-soft text-primary',
  violet: 'bg-violet-soft text-violet',
  orange: 'bg-orange-soft text-orange',
  green: 'bg-green-soft text-green',
  red: 'bg-red-soft text-red',
  muted: 'bg-surface-2 text-muted',
}

export function Badge({ tone = 'muted', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', BADGE[tone], className)}>
      {children}
    </span>
  )
}

export function Kpi({
  label,
  value,
  tone = 'ink',
  hint,
}: {
  label: string
  value: ReactNode
  tone?: 'ink' | 'primary' | 'violet' | 'orange' | 'green' | 'red'
  hint?: ReactNode
}) {
  const color = { ink: 'text-ink', primary: 'text-primary', violet: 'text-violet', orange: 'text-orange', green: 'text-green', red: 'text-red' }[tone]
  return (
    <div className="card px-5 py-4">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className={cx('text-3xl font-bold tracking-tight tabular-nums', color)}>{value}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
    </div>
  )
}

/** Carte d'indicateur cliquable : choisit un filtre et descend vers la liste correspondante. */
export function KpiButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="rounded-2xl text-left transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
      {children}
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-surface p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'relative rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
            value === o.value ? 'text-ink' : 'text-muted hover:text-ink',
          )}
        >
          {value === o.value && (
            <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-lg bg-surface-3" transition={{ duration: 0.2 }} />
          )}
          <span className="relative flex items-center gap-1.5">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Spinner({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted" role="status">
      <Loader2 className="size-4 animate-spin" /> {label}
    </div>
  )
}

export function ErrorState({ error, children }: { error?: unknown; children?: ReactNode }) {
  const msg = error instanceof Error ? error.message : 'Une erreur est survenue.'
  return (
    <div className="card flex items-start gap-3 border-orange/40 p-5 text-sm" role="alert">
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-orange" />
      <div>
        <div className="font-semibold text-ink">{msg}</div>
        {children && <div className="mt-1 text-muted">{children}</div>}
      </div>
    </div>
  )
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-surface-2 text-muted">{icon}</div>}
      <div className="font-semibold text-ink">{title}</div>
      {children && <div className="mt-1.5 max-w-md text-sm text-muted">{children}</div>}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // Rendue dans <body> : une fenêtre ouverte depuis l'en-tête (qui a un flou d'arrière-plan)
  // serait sinon limitée à la hauteur de l'en-tête et passerait derrière la page.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/40 p-4 pt-[10vh] backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cx('card w-full p-6 shadow-pop', wide ? 'max-w-2xl' : 'max-w-md')}
            initial={{ y: 12, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{title}</h2>
              <button className="btn-ghost -mr-2 p-1.5" onClick={onClose} aria-label="Fermer">
                <X className="size-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function ProgressBar({ value, tone }: { value: number; tone: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
      <motion.div
        className={cx('h-full rounded-full', tone)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      />
    </div>
  )
}

/** Petit carré signe +, ~, − utilisé dans les listes de changements. */
export function ChangeSign({ type }: { type: 'ajout' | 'modification' | 'suppression' }) {
  const s = {
    ajout: ['+', 'bg-green-soft text-green'],
    modification: ['~', 'bg-violet-soft text-violet'],
    suppression: ['−', 'bg-orange-soft text-orange'],
  }[type]
  return (
    <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-md text-sm font-bold', s[1])} aria-label={type}>
      {s[0]}
    </span>
  )
}

export function Select({
  label,
  value,
  onChange,
  children,
  className,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cx('flex items-center gap-2 text-sm text-muted', className)}>
      <span className="shrink-0">{label}</span>
      <select className="input w-auto max-w-[22rem] cursor-pointer py-1.5 font-medium" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  )
}
