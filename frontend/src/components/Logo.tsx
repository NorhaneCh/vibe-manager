import { useId } from 'react'

/**
 * Logo Vibe Manager, redessiné en SVG à partir du logo d'origine :
 * tête de robot au contour dégradé cyan → violet → magenta, visière sombre,
 * yeux lumineux et sourire. Net à toutes les tailles et lisible en mode sombre.
 */
export function LogoMark({ size = 36, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="0.55" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#e040c8" />
        </linearGradient>
        <linearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6f8fc" />
          <stop offset="1" stopColor="#c7d1e2" />
        </linearGradient>
        <radialGradient id={`e${id}`}>
          <stop offset="0" stopColor="#ecfeff" />
          <stop offset="0.45" stopColor="#67e8f9" />
          <stop offset="1" stopColor="#0891b2" />
        </radialGradient>
      </defs>
      {/* antenne */}
      <path d="M32 12 V6" stroke={`url(#g${id})`} strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="5" r="3.5" fill="#22d3ee" />
      {/* tête */}
      <rect x="7" y="12" width="50" height="45" rx="21" fill={`url(#g${id})`} />
      <rect x="11" y="16" width="42" height="37" rx="17" fill={`url(#f${id})`} />
      {/* circuits */}
      <path d="M17 22 h6 l3 3 M47 22 h-6 l-3 3" stroke="#a5b4fc" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {/* visière */}
      <rect x="15" y="25" width="34" height="16" rx="8" fill="#1e1b4b" />
      <circle cx="24.5" cy="33" r="4.4" fill={`url(#e${id})`} />
      <circle cx="39.5" cy="33" r="4.4" fill={`url(#e${id})`} />
      {/* sourire */}
      <path d="M26 46 q6 4.2 12 0" fill="none" stroke="#7c3aed" strokeWidth="2.6" strokeLinecap="round" />
      {/* oreilles */}
      <rect x="3" y="29" width="5" height="10" rx="2.5" fill="#8b5cf6" />
      <rect x="56" y="29" width="5" height="10" rx="2.5" fill="#d946ef" />
    </svg>
  )
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 select-none" aria-label="Vibe Manager">
      <LogoMark size={compact ? 30 : 36} />
      <span className="text-[1.35rem] leading-none font-extrabold tracking-tight">
        <span className="bg-gradient-to-r from-[#22b8e6] via-[#7c5cf6] to-[#d63fc4] bg-clip-text text-transparent">Vibe</span>{' '}
        <span className="text-ink">Manager</span>
      </span>
    </span>
  )
}
