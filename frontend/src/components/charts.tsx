import type { ReactNode } from 'react'

/** Point de courbe cliquable : cercle creux, plein et plus grand quand il est sélectionné. */
export function ClickableDot(props: {
  cx?: number
  cy?: number
  payload?: { sha: string }
  selected: string | null
  color: string
  onSelect: (sha: string) => void
}) {
  const { cx, cy, payload, selected, color, onSelect } = props
  if (cx === undefined || cy === undefined || !payload) return null
  const active = payload.sha === selected
  return (
    <g style={{ cursor: 'pointer' }} onClick={() => onSelect(payload.sha)} role="button" aria-label={`Commit ${payload.sha.slice(0, 7)}`}>
      <circle cx={cx} cy={cy} r={14} fill="transparent" />
      {active && <circle cx={cx} cy={cy} r={11} fill={color} opacity={0.18} />}
      <circle cx={cx} cy={cy} r={active ? 7 : 5} fill={active ? color : 'var(--surface)'} stroke={color} strokeWidth={2} />
    </g>
  )
}

export function ChartTooltip({ active, payload, render }: { active?: boolean; payload?: { payload: unknown }[]; render: (p: never) => ReactNode }) {
  if (!active || !payload?.length) return null
  return <div className="card px-3 py-2 text-xs shadow-pop">{render(payload[0]!.payload as never)}</div>
}

export const axisProps = {
  stroke: 'var(--axis)',
  tick: { fill: 'var(--muted)', fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: 'var(--border)' },
} as const
