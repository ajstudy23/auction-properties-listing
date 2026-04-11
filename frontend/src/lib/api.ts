/**
 * Axios instance pre-configured with:
 * - Base URL from env
 * - Cognito ID token injected on every request
 * - Automatic token refresh via Amplify
 * - Standardised error handling
 */
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios'
import { fetchAuthSession } from 'aws-amplify/auth'
import { useAuthStore } from '@/store/authStore'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30_000,
})

// ── Request interceptor: attach Cognito ID token ──────────────────────────────

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  try {
    const session = await fetchAuthSession()
    const token = session.tokens?.idToken?.toString()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  } catch {
    // Unauthenticated request — no token attached
  }
  return config
})

// ── Response interceptor: normalise errors ─────────────────────────────────────

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError<{ error?: { code: string; message: string } }>) => {
    const serverMsg = error.response?.data?.error?.message
    const status    = error.response?.status

    if (status === 401) {
      // Clear auth state — ProtectedRoute will redirect to /auth/login naturally
      useAuthStore.setState({ isAuthenticated: false, user: null, isLoading: false })
    }

    return Promise.reject(
      new ApiError(
        serverMsg ?? error.message ?? 'An unexpected error occurred.',
        status ?? 0,
        error.response?.data?.error?.code ?? 'UNKNOWN',
      )
    )
  },
)

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export default api
