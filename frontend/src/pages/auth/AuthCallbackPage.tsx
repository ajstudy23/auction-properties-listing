import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import Spinner from '@/components/ui/Spinner'

export default function AuthCallbackPage() {
  const { initAuth } = useAuthStore()
  const navigate = useNavigate()

  useEffect(() => {
    // Amplify handles the code exchange automatically; we just need to re-init auth state
    initAuth().then(() => navigate('/dashboard', { replace: true }))
  }, [initAuth, navigate])

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <Spinner className="h-8 w-8 mx-auto" />
        <p className="mt-3 text-sm text-gray-600">Completing sign in…</p>
      </div>
    </div>
  )
}
