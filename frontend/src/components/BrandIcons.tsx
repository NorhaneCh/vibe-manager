import { cx } from './ui'

export type Provider = 'github' | 'gitlab'

export const PROVIDER_LABEL: Record<Provider, string> = { github: 'GitHub', gitlab: 'GitLab' }
export const PROVIDER_HOST: Record<Provider, string> = { github: 'github.com', gitlab: 'gitlab.com' }

export function GithubMark({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

export function GitlabMark({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#E24329" d="m12 22.1 3.7-11.3H8.3L12 22.1z" />
      <path fill="#FC6D26" d="M12 22.1 8.3 10.8H3.1L12 22.1z" />
      <path fill="#FCA326" d="M3.1 10.8 2 14.2c-.1.3 0 .7.3.9L12 22.1 3.1 10.8z" />
      <path fill="#E24329" d="M3.1 10.8h5.2L6.1 3.9c-.1-.4-.6-.4-.7 0l-2.3 6.9z" />
      <path fill="#FC6D26" d="m12 22.1 3.7-11.3h5.2L12 22.1z" />
      <path fill="#FCA326" d="m20.9 10.8 1.1 3.4c.1.3 0 .7-.3.9L12 22.1l8.9-11.3z" />
      <path fill="#E24329" d="M20.9 10.8h-5.2l2.2-6.9c.1-.4.6-.4.7 0l2.3 6.9z" />
    </svg>
  )
}

export function ProviderMark({ provider, className }: { provider: Provider; className?: string }) {
  return provider === 'github' ? <GithubMark className={className} /> : <GitlabMark className={className} />
}

/** Onglets « GitHub | GitLab » soulignés, comme sur l'écran de connexion de la maquette. */
export function ProviderTabs({ value, onChange }: { value: Provider; onChange: (p: Provider) => void }) {
  return (
    <div role="tablist" aria-label="Fournisseur Git" className="grid grid-cols-2 border-b border-line">
      {(['github', 'gitlab'] as const).map((p) => (
        <button
          key={p}
          role="tab"
          aria-selected={value === p}
          onClick={() => onChange(p)}
          className={cx(
            'relative flex items-center justify-center gap-2.5 py-3 text-lg font-bold transition-colors',
            value === p ? 'text-ink' : 'text-muted hover:text-ink-2',
          )}
        >
          <ProviderMark provider={p} className="size-6" />
          {PROVIDER_LABEL[p]}
          <span className={cx('absolute inset-x-4 -bottom-px h-[3px] rounded-full transition-colors', value === p ? 'bg-ink' : 'bg-transparent')} />
        </button>
      ))}
    </div>
  )
}
