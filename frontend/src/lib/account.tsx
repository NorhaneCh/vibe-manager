import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'
import { useAuth } from './auth'
import type { Account } from './types'

const KEY = 'vh-account'

interface AccountState {
  accounts: Account[]
  current: Account | null
  setCurrentId: (id: number) => void
}

const AccountContext = createContext<AccountState | null>(null)

function stored(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

/** Compte actif (un utilisateur peut avoir plusieurs comptes). */
export function AccountProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { data: accounts = [] } = useQuery({ queryKey: ['accounts'], queryFn: api.accounts, enabled: !!user })
  const [currentId, setCurrentIdState] = useState<number | null>(stored)

  const current = accounts.find((a) => a.id === currentId) ?? accounts[0] ?? null

  useEffect(() => {
    if (current && current.id !== currentId) setCurrentIdState(current.id)
  }, [current, currentId])

  const setCurrentId = (id: number) => {
    setCurrentIdState(id)
    try {
      localStorage.setItem(KEY, String(id))
    } catch {
      /* rien */
    }
  }

  return <AccountContext.Provider value={{ accounts, current, setCurrentId }}>{children}</AccountContext.Provider>
}

export function useAccount() {
  const ctx = useContext(AccountContext)
  if (!ctx) throw new Error('useAccount doit être utilisé dans <AccountProvider>')
  return ctx
}
