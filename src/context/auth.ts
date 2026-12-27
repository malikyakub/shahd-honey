import { createContext, useContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'

export interface Profile {
  id: string
  role: 'admin' | 'customer' | string
  name: string | null
  phone: string | null
}

export interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  isAdmin: boolean
  signIn: (email: string, password: string) => Promise<Profile | null>
  signUpCustomer: (params: {
    phone: string
    pin: string
    name: string
  }) => Promise<Profile | null>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<Profile | null>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
