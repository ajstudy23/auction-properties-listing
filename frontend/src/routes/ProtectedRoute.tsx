import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore, type UserRole } from '@/store/authStore'

interface Props {
  roles?: UserRole[]
}

/**
 * Wraps routes that require authentication (and optionally specific roles).
 * Unauthenticated users → /auth/login (with return URL preserved)
 * Wrong role → /  (silently redirected home)
 */
export default function ProtectedRoute({ roles }: Props) {
  const { isAuthenticated, isLoading, hasRole } = useAuthStore()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth/login" state={{ from: location }} replace />
  }

  if (roles && roles.length > 0 && !hasRole(...roles)) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
