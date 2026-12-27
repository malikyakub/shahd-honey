import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase'
import { phoneToAuthEmail } from '../lib/phone'
import { AuthContext, type Profile } from './auth'

async function fetchProfile(userId: string): Promise<Profile | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('profiles')
    .select('id, role, name, phone')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.error('Failed to read profile:', error)
    return null
  }
  return (data as Profile | null) ?? null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    if (!supabase) {
      return () => {
        mountedRef.current = false
      }
    }

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mountedRef.current) return
        const s = data.session ?? null
        setSession(s)
        if (s?.user) {
          const p = await fetchProfile(s.user.id)
          if (mountedRef.current) setProfile(p)
        } else {
          setProfile(null)
        }
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mountedRef.current) return
      setSession(nextSession)
      if (!nextSession?.user) {
        setProfile(null)
        return
      }
      // Defer profile fetch to avoid blocking inside Supabase auth callback
      window.setTimeout(() => {
        if (!mountedRef.current) return
        fetchProfile(nextSession.user.id).then((p) => {
          if (mountedRef.current) setProfile(p)
        })
      }, 0)
    })

    return () => {
      mountedRef.current = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<Profile | null> => {
    const client = requireSupabase()
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) throw error
    setSession(data.session)
    const p = data.user ? await fetchProfile(data.user.id) : null
    if (mountedRef.current) setProfile(p)
    return p
  }, [])

  const signUpCustomer = useCallback(
    async ({ phone, pin, name }: { phone: string; pin: string; name: string }): Promise<Profile | null> => {
      const client = requireSupabase()
      const email = phoneToAuthEmail(phone)
      if (!email) throw new Error('invalid_phone')
      const { data, error } = await client.auth.signUp({
        email,
        password: pin,
        options: {
          data: {
            name: name.trim(),
            phone: phone.trim(),
          },
        },
      })
      if (error) throw error
      if (data.session) setSession(data.session)
      const p = data.user ? await fetchProfile(data.user.id) : null
      if (mountedRef.current) setProfile(p)
      return p
    },
    [],
  )

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    if (mountedRef.current) {
      setSession(null)
      setProfile(null)
    }
  }, [])

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    const uid = session?.user?.id
    if (!uid) return null
    const p = await fetchProfile(uid)
    if (mountedRef.current) setProfile(p)
    return p
  }, [session?.user?.id])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      isAdmin: profile?.role === 'admin',
      signIn,
      signUpCustomer,
      signOut,
      refreshProfile,
    }),
    [session, profile, loading, signIn, signUpCustomer, signOut, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
