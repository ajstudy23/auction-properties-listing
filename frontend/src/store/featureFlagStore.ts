import { create } from 'zustand'
import { api } from '@/lib/api'

interface FlagState {
  flags: Record<string, boolean>
  loadFlags: () => Promise<void>
  isEnabled: (flag: string) => boolean
}

const FLAG_DEFAULTS: Record<string, boolean> = {
  broker_submissions_enabled: true,
  user_registration_open:     true,
  google_login_enabled:       true,
  alerts_enabled:             true,
  map_view_enabled:           true,
}

export const useFeatureFlagStore = create<FlagState>((set, get) => ({
  flags: FLAG_DEFAULTS,

  loadFlags: async () => {
    try {
      // Fetch each flag individually (public endpoint, no auth required)
      const flagNames = Object.keys(FLAG_DEFAULTS)
      const results = await Promise.allSettled(
        flagNames.map((name) =>
          api.get(`/feature-flags/${name}`).then((r) => ({ name, value: r.data.data.is_enabled as boolean }))
        )
      )
      const loaded: Record<string, boolean> = { ...FLAG_DEFAULTS }
      results.forEach((r) => {
        if (r.status === 'fulfilled') loaded[r.value.name] = r.value.value
      })
      set({ flags: loaded })
    } catch {
      // Use defaults on failure — non-fatal
    }
  },

  isEnabled: (flag: string) => get().flags[flag] ?? FLAG_DEFAULTS[flag] ?? true,
}))
