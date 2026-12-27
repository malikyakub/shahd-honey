import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/auth'

export function CustomerGuard({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center bg-cream">
        <Loader2 size={32} className="animate-spin text-amber-deep" />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login?next=/stamp-card" replace />
  }

  return <>{children}</>
}
