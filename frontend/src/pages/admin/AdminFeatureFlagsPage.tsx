import { useQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse } from '@/types'
import Spinner from '@/components/ui/Spinner'
import { useAuthStore } from '@/store/authStore'
import { ToggleLeft, Zap, Users, LogIn, Bell, Map } from 'lucide-react'

interface FeatureFlag {
  flag_name:   string
  is_enabled:  boolean
  updated_at?: string
}

const FLAG_META: Record<string, { label: string; description: string; Icon: typeof ToggleLeft }> = {
  broker_submissions_enabled: {
    label:       'Broker Submissions',
    description: 'Allow brokers to submit properties for admin review and publishing.',
    Icon:        Zap,
  },
  user_registration_open: {
    label:       'User Registration',
    description: 'Allow new users to create an account on the platform.',
    Icon:        Users,
  },
  google_login_enabled: {
    label:       'Google Login',
    description: 'Enable sign-in with Google OAuth for faster authentication.',
    Icon:        LogIn,
  },
  alerts_enabled: {
    label:       'Search Alerts',
    description: 'Let users create saved search alerts and receive notifications.',
    Icon:        Bell,
  },
  map_view_enabled: {
    label:       'Map View',
    description: 'Show an interactive map view on the property search page.',
    Icon:        Map,
  },
}

export default function AdminFeatureFlagsPage() {
  const { user } = useAuthStore()
  const isSuperAdmin = user?.role === 'SUPER_ADMIN'
  const qc = useQueryClient()

  const { data, isLoading } = useQuery('feature-flags-admin', async () => {
    const res = await api.get<ApiResponse<FeatureFlag[]>>('/feature-flags')
    return res.data.data
  })

  const { mutate: toggle } = useMutation(
    async ({ name, enabled }: { name: string; enabled: boolean }) => {
      await api.put(`/feature-flags/${name}`, { is_enabled: enabled })
    },
    { onSuccess: () => qc.invalidateQueries('feature-flags-admin') },
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Feature Flags</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isSuperAdmin
            ? 'Toggle features on or off across the entire platform.'
            : 'View current feature flag states. Super Admin access required to change.'}
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : (
        <div className="space-y-3">
          {(data ?? []).map((flag) => {
            const meta = FLAG_META[flag.flag_name]
            const Icon = meta?.Icon ?? ToggleLeft
            return (
              <div
                key={flag.flag_name}
                className="flex items-center gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-100"
              >
                {/* Icon */}
                <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
                  flag.is_enabled ? 'bg-blue-50' : 'bg-slate-100'
                }`}>
                  <Icon className={`h-5 w-5 ${flag.is_enabled ? 'text-blue-600' : 'text-slate-400'}`} />
                </div>

                {/* Text */}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {meta?.label ?? flag.flag_name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                    {meta?.description ?? 'No description.'}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-400">{flag.flag_name}</p>
                </div>

                {/* Toggle */}
                <div className="flex flex-shrink-0 items-center gap-3">
                  <span className={`text-xs font-medium ${flag.is_enabled ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {flag.is_enabled ? 'On' : 'Off'}
                  </span>
                  {isSuperAdmin ? (
                    <button
                      onClick={() => toggle({ name: flag.flag_name, enabled: !flag.is_enabled })}
                      role="switch"
                      aria-checked={flag.is_enabled}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                        flag.is_enabled ? 'bg-blue-600' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          flag.is_enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  ) : (
                    <div className={`h-6 w-11 rounded-full ${flag.is_enabled ? 'bg-blue-600' : 'bg-slate-200'} opacity-50`}>
                      <div className={`m-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${flag.is_enabled ? 'translate-x-5' : 'translate-x-0'}`} />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
