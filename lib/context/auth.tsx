'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { createHousehold } from '@/lib/queries/households'
import type { User } from '@supabase/supabase-js'

const PUBLIC_PREFIXES = ['/login', '/signup', '/join']

interface AuthContextType {
  user:        User | null
  householdId: string | null
  displayName: string | null
  loading:     boolean
  signOut:     () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null, householdId: null, displayName: null, loading: true, signOut: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router   = useRouter()
  const [user,        setUser]        = useState<User | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState<string | null>(null)
  const [loading,     setLoading]     = useState(true)

  useEffect(() => {
    const supabase = createClient()
    // Do NOT make any supabase.from() calls inside this callback — that would
    // call getSession() while initializePromise is still pending, causing a deadlock.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null)
      if (!session?.user) {
        setHouseholdId(null)
        setDisplayName(null)
        setLoading(false)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  // Fetch household data in a separate effect so it runs AFTER initializePromise resolves.
  useEffect(() => {
    if (!user) return
    const supabase = createClient()
    ;(async () => {
      try {
        // limit(1) rather than maybeSingle(): two membership rows (own household
        // plus an accepted invite) would make maybeSingle() error and leave the
        // whole app looking empty.
        const loadMembership = async () => {
          const { data } = await supabase
            .from('household_members')
            .select('household_id, display_name')
            .eq('user_id', user.id)
            .limit(1)
          return data?.[0] ?? null
        }

        let membership = await loadMembership()

        // Signup that required email confirmation couldn't create the household
        // at signup time (no session yet) — finish it now that the user has one.
        const pending = !membership && localStorage.getItem('rov-pending-household')
        if (pending) {
          const { householdName, displayName: pendingName } = JSON.parse(pending)
          await createHousehold(householdName, pendingName)
          localStorage.removeItem('rov-pending-household')
          membership = await loadMembership()
        }

        setHouseholdId(membership?.household_id ?? null)
        setDisplayName(membership?.display_name ?? null)
      } finally {
        setLoading(false)
      }
    })()
  }, [user?.id])

  // Session ended — sign-out, expiry, or a revoked token. Leave the page instead
  // of stranding the user on a screen whose data calls all throw "Not authenticated".
  useEffect(() => {
    if (loading || user) return
    if (PUBLIC_PREFIXES.some(p => pathname.startsWith(p))) return
    router.replace('/login')
  }, [loading, user, pathname, router])

  async function signOut() {
    await createClient().auth.signOut()
    // Hard navigation: the middleware then re-evaluates with no session, and no
    // server-rendered tree that still assumed a user survives the transition.
    window.location.assign('/login')
  }

  return (
    <AuthContext.Provider value={{ user, householdId, displayName, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
