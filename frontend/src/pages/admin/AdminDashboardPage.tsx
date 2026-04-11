import { useQuery } from 'react-query'
import { Link } from 'react-router-dom'
import api from '@/lib/api'
import type { ApiResponse } from '@/types'
import Spinner from '@/components/ui/Spinner'
import { Building2, FileCheck2, MessageSquare, Users, Plus, ArrowRight } from 'lucide-react'

interface Stats {
  total_active_properties:   number
  total_pending_submissions: number
  total_new_enquiries:       number
  total_users:               number
}

const STAT_CARDS = (s?: Stats) => [
  {
    label:   'Active Properties',
    value:   s?.total_active_properties,
    to:      '/admin/properties',
    Icon:    Building2,
    color:   'text-blue-600',
    bg:      'bg-blue-50',
    ring:    'ring-blue-100',
  },
  {
    label:   'Pending Submissions',
    value:   s?.total_pending_submissions,
    to:      '/admin/submissions',
    Icon:    FileCheck2,
    color:   'text-amber-600',
    bg:      'bg-amber-50',
    ring:    'ring-amber-100',
  },
  {
    label:   'New Enquiries',
    value:   s?.total_new_enquiries,
    to:      '/admin/enquiries',
    Icon:    MessageSquare,
    color:   'text-rose-600',
    bg:      'bg-rose-50',
    ring:    'ring-rose-100',
  },
  {
    label:   'Registered Users',
    value:   s?.total_users,
    to:      '/admin/users',
    Icon:    Users,
    color:   'text-emerald-600',
    bg:      'bg-emerald-50',
    ring:    'ring-emerald-100',
  },
]

const QUICK_ACTIONS = [
  { label: 'Add new property listing', to: '/admin/properties/new', Icon: Plus },
  { label: 'Review pending submissions', to: '/admin/submissions', Icon: FileCheck2 },
  { label: 'Respond to enquiries', to: '/admin/enquiries', Icon: MessageSquare },
]

export default function AdminDashboardPage() {
  const { data: stats, isLoading } = useQuery('admin-stats', async () => {
    const res = await api.get<ApiResponse<Stats>>('/admin/stats')
    return res.data.data
  })

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">Overview of your auction platform</p>
      </div>

      {/* Stat cards */}
      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {STAT_CARDS(stats).map(({ label, value, to, Icon, color, bg, ring }) => (
            <Link
              key={label}
              to={to}
              className={`group relative overflow-hidden rounded-xl bg-white p-6 shadow-sm ring-1 ${ring} transition-all hover:shadow-md hover:-translate-y-0.5`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">{label}</p>
                  <p className={`mt-2 text-3xl font-bold ${color}`}>
                    {value ?? <span className="text-slate-300">—</span>}
                  </p>
                </div>
                <div className={`rounded-xl p-2.5 ${bg}`}>
                  <Icon className={`h-5 w-5 ${color}`} />
                </div>
              </div>
              <div className={`mt-4 flex items-center gap-1 text-xs font-medium ${color} opacity-0 transition-opacity group-hover:opacity-100`}>
                View all <ArrowRight className="h-3 w-3" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Quick actions */}
      <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Quick Actions</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {QUICK_ACTIONS.map(({ label, to, Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
