/**
 * Auth store — wraps AWS Amplify Cognito session.
 * Single source of truth for current user, role, and auth state.
 */
import { create } from 'zustand'
import { fetchAuthSession, getCurrentUser, signOut as amplifySignOut } from 'aws-amplify/auth'

export type UserRole = 'RETAIL_BUYER' | 'BROKER' | 'INVESTOR' | 'ADMIN' | 'SUPER_ADMIN'

const ROLE_PRECEDENCE: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'BROKER', 'INVESTOR', 'RETAIL_BUYER']

interface AuthUser {
  userId: string
  email: string
  name?: string
  role: UserRole
}

interface AuthState {
  user:         AuthUser | null
  isLoading:    boolean
  isAuthenticated: boolean
  initAuth:     () => Promise<void>
  signOut:      () => Promise<void>
  hasRole:      (...roles: UserRole[]) => boolean
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user:            null,
  isLoading:       true,
  isAuthenticated: false,

  initAuth: async () => {
    set({ isLoading: true })
    try {
      const cognitoUser = await getCurrentUser()
      const session     = await fetchAuthSession()
      const claims      = session.tokens?.idToken?.payload ?? {}

      // Determine highest-precedence role from Cognito groups
      const rawGroups = (claims['cognito:groups'] ?? []) as string[]
      const role: UserRole = ROLE_PRECEDENCE.find((r) => rawGroups.includes(r)) ?? 'RETAIL_BUYER'

      set({
        isAuthenticated: true,
        user: {
          userId: cognitoUser.userId,
          email:  (claims['email'] as string) ?? '',
          name:   (claims['name'] as string) ?? '',
          role,
        },
        isLoading: false,
      })
    } catch {
      set({ isAuthenticated: false, user: null, isLoading: false })
    }
  },

  signOut: async () => {
    await amplifySignOut()
    set({ isAuthenticated: false, user: null })
  },

  hasRole: (...roles: UserRole[]) => {
    const { user } = get()
    if (!user) return false
    return roles.includes(user.role)
  },
}))
