import { Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../../context/auth'
import { AdminLayout } from './AdminLayout'

export function AdminGuard() {
  const { session, profile, loading, signOut } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center bg-cream">
        <Loader2 size={32} className="animate-spin text-amber-deep" />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login?next=/admin" replace />
  }

  if (profile?.role !== 'admin') {
    return <Navigate to="/stamp-card" replace />
  }

  return <AdminLayout onLogout={() => void signOut()} />
}
