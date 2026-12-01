import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'
import { useAuth } from './auth'
import type { Theme, User } from './types'

const KEY = 'vh-theme'

function readStored(): Theme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light' // clair par défaut
  } catch {
    return 'light'
  }
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* stockage indisponible */
  }
}

const ThemeContext = createContext<{ theme: Theme; setTheme: (t: Theme) => void } | null>(null)

/**
 * Thème clair / sombre. Le choix est mémorisé localement (pas de flash au chargement)
 * et sur le compte de l'utilisateur (retrouvé sur un autre navigateur).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [theme, setThemeState] = useState<Theme>(readStored)

  useEffect(() => apply(theme), [theme])

  // À la connexion, on reprend le thème enregistré sur le compte
  useEffect(() => {
    if (user?.theme) setThemeState(user.theme)
  }, [user?.id, user?.theme])

  const setTheme = useCallback(
    (t: Theme) => {
      setThemeState(t)
      if (user && user.theme !== t) {
        qc.setQueryData<User | null>(['me'], (u) => (u ? { ...u, theme: t } : u))
        api.updateMe({ theme: t }).catch(() => {
          /* le choix reste mémorisé localement */
        })
      }
    },
    [user, qc],
  )

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme doit être utilisé dans <ThemeProvider>')
  return ctx
}
