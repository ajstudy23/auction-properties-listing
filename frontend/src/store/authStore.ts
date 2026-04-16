/**
 * Auth store — wraps AWS Amplify Cognito session.
 * Single source of truth for current user, role, and auth state.
 */
import { create } from 'zustand'
import { fetchAuthSession, getCurrentUser, signOut as amplifySignOut } from 'aws-amplify/auth'
import { queryClient } from '../main'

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

      const prevUserId = get().user?.userId
      const newUserId  = cognitoUser.userId

      // If a different user is now authenticated, clear the entire query cache
      // so user A's saved properties / enquiries never bleed into user B's session.
      if (prevUserId && prevUserId !== newUserId) {
        queryClient.clear()
      }

      set({
        isAuthenticated: true,
        user: {
          userId: newUserId,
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
    // Clear all cached query data so the next user gets a clean slate
    queryClient.clear()
    set({ isAuthenticated: false, user: null })
  },

  hasRole: (...roles: UserRole[]) => {
    const { user } = get()
    if (!user) return false
    return roles.includes(user.role)
  },
}))
