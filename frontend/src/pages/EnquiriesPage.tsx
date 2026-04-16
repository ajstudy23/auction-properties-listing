import { useState } from 'react'
import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Enquiry, EnquiryStatus } from '@/types'
import { formatDate } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { Link } from 'react-router-dom'

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<EnquiryStatus, { label: string; cls: string; bar: string; dot: string }> = {
  new:       { label: 'Sent',      cls: 'bg-amber-100 text-amber-700',   bar: 'bg-amber-400',   dot: 'bg-amber-400' },
  read:      { label: 'Seen',      cls: 'bg-blue-100 text-blue-700',     bar: 'bg-blue-400',    dot: 'bg-blue-400' },
  responded: { label: 'Replied',   cls: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  closed:    { label: 'Closed',    cls: 'bg-gray-100 text-gray-500',     bar: 'bg-gray-300',    dot: 'bg-gray-400' },
}

type TabKey = EnquiryStatus | 'all'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'all',       label: 'All' },
  { key: 'new',       label: 'Sent' },
  { key: 'read',      label: 'Seen' },
  { key: 'responded', label: 'Replied' },
  { key: 'closed',    label: 'Closed' },
]

// ── Enquiry card ──────────────────────────────────────────────────────────────
function EnquiryCard({ e }: { e: Enquiry }) {
  const [expanded, setExpanded] = useState(false)
  const cfg = STATUS_CONFIG[e.status] ?? STATUS_CONFIG.new
  const longMessage = e.message.length > 200

  return (
    <div className="group relative bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:-translate-y-px transition-all duration-150 overflow-hidden">
      {/* Status bar */}
      <div className={`absolute inset-y-0 left-0 w-0.5 ${cfg.bar}`} />

      <div className="p-5 pl-6">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <Link
              to={`/properties/${e.property_id}`}
              className="group/link inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
            >
              <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12" />
              </svg>
              View Property →
            </Link>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${cfg.cls}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
              {cfg.label}
            </span>
            <span className="text-xs text-gray-400">{formatDate(e.created_at)}</span>
          </div>
        </div>

        {/* Message bubble (outgoing) */}
        <div className="mt-3">
          <div className="flex justify-end">
            <div className="max-w-[85%] bg-emerald-50 border border-emerald-100 rounded-2xl rounded-tr-sm px-4 py-2.5">
              <p className={`text-sm text-gray-800 leading-relaxed whitespace-pre-line ${!expanded && longMessage ? 'line-clamp-3' : ''}`}>
                {e.message}
              </p>
              {longMessage && (
                <button
                  onClick={() => setExpanded((v) => !v)}
                  className="text-xs text-emerald-600 hover:text-emerald-700 mt-1 font-medium"
                >
                  {expanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Admin reply bubble (incoming) */}
        {e.admin_notes && (
          <div className="mt-3">
            <div className="flex items-start gap-2.5">
              {/* Avatar */}
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                <svg className="w-3.5 h-3.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-gray-400 mb-1 font-medium">Team Response</p>
                <div className="bg-blue-50 border border-blue-100 rounded-2xl rounded-tl-sm px-4 py-2.5">
                  <p className="text-sm text-blue-900 leading-relaxed">{e.admin_notes}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Timeline */}
        {e.updated_at !== e.created_at && (
          <p className="mt-3 text-xs text-gray-400 text-right">
            Last updated {formatDate(e.updated_at)}
          </p>
        )}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function EnquiriesPage() {
  const [tab, setTab] = useState<TabKey>('all')

  const { data, isLoading } = useQuery('my-enquiries', async () => {
    const res = await api.get<ApiResponse<Enquiry[]>>('/users/me/enquiries')
    return res.data.data
  })

  const all = data ?? []
  const filtered = tab === 'all' ? all : all.filter((e) => e.status === tab)

  const counts: Record<TabKey, number> = {
    all:       all.length,
    new:       all.filter((e) => e.status === 'new').length,
    read:      all.filter((e) => e.status === 'read').length,
    responded: all.filter((e) => e.status === 'responded').length,
    closed:    all.filter((e) => e.status === 'closed').length,
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">My Enquiries</h1>
            <p className="text-sm text-gray-500 mt-0.5">Track enquiries you've sent about bank auction properties.</p>
          </div>
          {counts.responded > 0 && (
            <span className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 text-emerald-700 text-xs font-semibold px-3 py-1.5 rounded-full flex-shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {counts.responded} repl{counts.responded > 1 ? 'ies' : 'y'} received
            </span>
          )}
        </div>

        {/* Tabs */}
        {all.length > 0 && (
          <div className="flex gap-1 mt-4 overflow-x-auto pb-0.5">
            {TABS.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                  tab === key
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'
                }`}
              >
                {label}
                {counts[key] > 0 && (
                  <span className={`text-xs px-1.5 py-0.5 rounded-full min-w-[20px] text-center ${
                    tab === key ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-600'
                  }`}>
                    {counts[key]}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
      ) : all.length === 0 ? (
        <EmptyState
          title="No enquiries yet"
          description="When you send an enquiry about a property, it will appear here. Our team typically responds within 24 hours."
          action={<Link to="/properties" className="btn-primary">Browse Properties</Link>}
        />
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-sm text-gray-500">
          No enquiries with status "{TABS.find((t) => t.key === tab)?.label}".
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((e) => (
            <EnquiryCard key={e.enquiry_id} e={e} />
          ))}
        </div>
      )}
    </div>
  )
}
