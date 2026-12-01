import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from './api'
import type { User } from './types'

interface AuthState {
  user: User | null
  loading: boolean
  login: (token: string) => void
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const hasToken = !!tokenStore.get()
  const me = useQuery({ queryKey: ['me'], queryFn: api.me, enabled: hasToken, retry: false, staleTime: 5 * 60_000 })

  const logout = useCallback(() => {
    tokenStore.clear()
    qc.clear()
    qc.setQueryData(['me'], null)
  }, [qc])

  const login = useCallback(
    (token: string) => {
      tokenStore.set(token)
      qc.invalidateQueries({ queryKey: ['me'] })
    },
    [qc],
  )

  useEffect(() => setUnauthorizedHandler(logout), [logout])

  const value = useMemo<AuthState>(
    () => ({
      user: tokenStore.get() ? (me.data ?? null) : null,
      loading: hasToken && me.isPending,
      login,
      logout,
    }),
    [me.data, me.isPending, hasToken, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return ctx
}
