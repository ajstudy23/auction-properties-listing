import { Link } from 'react-router-dom'
import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, Enquiry, Alert, Submission } from '@/types'
import { useAuthStore } from '@/store/authStore'
import { formatINRShort, formatDate, relativeAuctionDate, daysUntil } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'

// ── Shared: Stat Card ──────────────────────────────────────────────────────────
function StatCard({
  label, value, icon, to, accent, sub,
}: {
  label: string
  value: number | string
  icon: React.ReactNode
  to: string
  accent: string
  sub?: string
}) {
  return (
    <Link
      to={to}
      className="group relative bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 overflow-hidden"
    >
      <div className={`absolute inset-x-0 top-0 h-0.5 ${accent}`} />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-2xl font-bold text-gray-900 tracking-tight">{value}</p>
          <p className="text-xs text-gray-500 mt-1 font-medium">{label}</p>
          {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
        </div>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white ${accent}`}>
          {icon}
        </div>
      </div>
    </Link>
  )
}

// ── Shared: Urgency badge ──────────────────────────────────────────────────────
function UrgencyBadge({ dateStr }: { dateStr: string }) {
  const days = daysUntil(dateStr)
  if (days < 0) return <span className="text-xs text-gray-400">Auction passed</span>
  if (days === 0) return <span className="text-xs font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">Today!</span>
  if (days <= 3) return <span className="text-xs font-semibold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">In {days}d</span>
  if (days <= 7) return <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">In {days}d</span>
  return <span className="text-xs text-gray-500">{relativeAuctionDate(dateStr)}</span>
}

const ENQUIRY_STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  new:       { label: 'New',       cls: 'bg-amber-100 text-amber-700' },
  read:      { label: 'Read',      cls: 'bg-blue-100 text-blue-700' },
  responded: { label: 'Replied',   cls: 'bg-emerald-100 text-emerald-700' },
  closed:    { label: 'Closed',    cls: 'bg-gray-100 text-gray-500' },
}

const SUBMISSION_STATUS_CONFIG: Record<string, { label: string; cls: string; dot: string }> = {
  draft:    { label: 'Draft',          cls: 'bg-gray-100 text-gray-600',     dot: 'bg-gray-400'    },
  pending:  { label: 'Pending Review', cls: 'bg-amber-100 text-amber-700',   dot: 'bg-amber-500'   },
  approved: { label: 'Approved',       cls: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' },
  rejected: { label: 'Rejected',       cls: 'bg-red-100 text-red-700',       dot: 'bg-red-500'     },
}

// ── Broker Dashboard ───────────────────────────────────────────────────────────
function BrokerDashboard({ firstName }: { firstName: string }) {
  const { data: submissions, isLoading } = useQuery('broker-submissions', async () => {
    const res = await api.get<ApiResponse<Submission[]>>('/submissions')
    return res.data.data
  })

  const all = submissions ?? []
  const counts = {
    total:    all.length,
    draft:    all.filter((s) => s.status === 'draft').length,
    pending:  all.filter((s) => s.status === 'pending').length,
    approved: all.filter((s) => s.status === 'approved').length,
    rejected: all.filter((s) => s.status === 'rejected').length,
  }
  const livePropCount = all.filter((s) => s.status === 'approved' && s.linked_property_id).length
  const recent = [...all].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5)

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">

      {/* Hero */}
      <div className="relative bg-primary-50 border border-primary/15 rounded-2xl p-6 sm:p-8 overflow-hidden">
        <div className="absolute -right-8 -top-8 w-40 h-40 bg-white/5 rounded-full" />
        <div className="absolute -right-2 top-16 w-24 h-24 bg-white/5 rounded-full" />
        <div className="relative">
          <p className="text-ink-400 text-sm font-medium mb-1">
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink-900">Welcome back, {firstName}!</h1>
          <p className="text-ink-500 mt-1 text-sm">
            {counts.pending > 0
              ? `${counts.pending} submission${counts.pending > 1 ? 's' : ''} pending admin review.`
              : counts.approved > 0
              ? `${counts.approved} propert${counts.approved > 1 ? 'ies' : 'y'} approved and live.`
              : 'Start submitting bank auction properties to get listed.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/broker/submit"
              className="inline-flex items-center gap-1.5 bg-primary text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-primary-600 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Submit Property
            </Link>
            <Link
              to="/broker/submissions"
              className="inline-flex items-center gap-1.5 bg-white border border-primary/20 text-ink-700 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-ink-50 transition-colors"
            >
              View All Submissions
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
              </svg>
            </Link>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Total Submitted"
          value={isLoading ? '…' : counts.total}
          to="/broker/submissions"
          accent="bg-gold-400"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
            </svg>
          }
        />
        <StatCard
          label="Pending Review"
          value={isLoading ? '…' : counts.pending}
          to="/broker/submissions"
          accent="bg-amber-500"
          sub={counts.draft > 0 ? `${counts.draft} draft` : undefined}
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
          }
        />
        <StatCard
          label="Approved & Live"
          value={isLoading ? '…' : counts.approved}
          to="/broker/submissions"
          accent="bg-primary"
          sub={livePropCount > 0 ? `${livePropCount} with property page` : undefined}
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
          }
        />
        <StatCard
          label="Rejected"
          value={isLoading ? '…' : counts.rejected}
          to="/broker/submissions"
          accent="bg-red-400"
          sub={counts.rejected > 0 ? 'Needs revision' : undefined}
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
            </svg>
          }
        />
      </div>

      {/* Notification pills */}
      {(counts.pending > 0 || counts.rejected > 0) && (
        <div className="flex flex-wrap gap-3">
          {counts.pending > 0 && (
            <Link to="/broker/submissions" className="flex items-center gap-2 bg-amber-50 border border-amber-100 text-amber-700 text-sm font-medium px-4 py-2.5 rounded-xl hover:bg-amber-100 transition-colors">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              {counts.pending} submission{counts.pending > 1 ? 's' : ''} awaiting review
            </Link>
          )}
          {counts.rejected > 0 && (
            <Link to="/broker/submissions" className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-700 text-sm font-medium px-4 py-2.5 rounded-xl hover:bg-red-100 transition-colors">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              {counts.rejected} rejected — check admin notes
            </Link>
          )}
        </div>
      )}

      {/* Recent submissions */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-ink-900">Recent Submissions</h2>
          <Link to="/broker/submissions" className="text-xs text-primary hover:text-primary-600 font-medium">View all →</Link>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : recent.length === 0 ? (
          <div className="bg-gray-50 border border-dashed border-gray-200 rounded-2xl p-8 text-center">
            <p className="text-sm text-gray-500">No submissions yet.</p>
            <Link to="/broker/submit" className="mt-2 inline-block text-sm text-blue-600 hover:underline font-medium">
              Submit your first property →
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {recent.map((s) => {
              const d = s.raw_property_data as Record<string, unknown>
              const cfg = SUBMISSION_STATUS_CONFIG[s.status]
              const title = (d.title as string) || 'Untitled submission'
              const city  = (d.city as string) || ''
              const state = (d.state as string) || ''
              const bank  = (d.bank_name as string) || ''
              const price = typeof d.reserve_price === 'number' ? formatINRShort(d.reserve_price) : null
              const thumb = Array.isArray(d.images) && d.images.length > 0 ? (d.images[0] as string) : null

              return (
                <div
                  key={s.submission_id}
                  className={`flex items-start gap-4 bg-white rounded-2xl border ${s.status === 'rejected' ? 'border-red-100' : s.status === 'approved' ? 'border-emerald-100' : 'border-gray-100'} p-4 shadow-sm`}
                >
                  {/* Status accent bar */}
                  <div className={`w-1 self-stretch rounded-full flex-shrink-0 ${cfg.dot}`} />

                  {/* Thumbnail */}
                  {thumb ? (
                    <img src={thumb} alt={title} className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                      <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Z" />
                      </svg>
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-ink-900 truncate">{title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {[bank, city, state].filter(Boolean).join(' · ')}
                      {price && <span className="ml-2 font-medium text-gray-700">{price}</span>}
                    </p>

                    {/* Admin notes for rejected/approved */}
                    {s.admin_notes && (
                      <div className={`mt-2 text-xs px-3 py-1.5 rounded-lg ${s.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>
                        <span className="font-semibold">Admin: </span>{s.admin_notes}
                      </div>
                    )}

                    {/* Link to live property if approved */}
                    {s.linked_property_id && (
                      <Link to={`/properties/${s.linked_property_id}`} className="mt-1.5 inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium">
                        View live listing →
                      </Link>
                    )}
                  </div>

                  <div className="flex-shrink-0 text-right space-y-1">
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${cfg.cls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                      {cfg.label}
                    </span>
                    <p className="text-xs text-gray-400">{formatDate(s.updated_at)}</p>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Submission pipeline summary (if any exist) */}
      {!isLoading && counts.total > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-ink-900 mb-3">Submission Pipeline</h2>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center gap-3 text-xs text-gray-500 font-medium mb-3">
              <span>{counts.total} total</span>
              <span className="text-gray-200">|</span>
              <span className="text-gray-400">{counts.draft} draft</span>
              <span className="text-amber-600">{counts.pending} pending</span>
              <span className="text-emerald-600">{counts.approved} approved</span>
              <span className="text-red-500">{counts.rejected} rejected</span>
            </div>
            <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5">
              {counts.draft > 0 && (
                <div className="bg-gray-300 rounded-l-full" style={{ width: `${(counts.draft / counts.total) * 100}%` }} />
              )}
              {counts.pending > 0 && (
                <div className="bg-amber-400" style={{ width: `${(counts.pending / counts.total) * 100}%` }} />
              )}
              {counts.approved > 0 && (
                <div className="bg-emerald-500" style={{ width: `${(counts.approved / counts.total) * 100}%` }} />
              )}
              {counts.rejected > 0 && (
                <div className="bg-red-400 rounded-r-full" style={{ width: `${(counts.rejected / counts.total) * 100}%` }} />
              )}
            </div>
          </div>
        </section>
      )}

      {/* Quick links */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          { label: 'Submit Property',   to: '/broker/submit',      icon: '➕' },
          { label: 'My Submissions',    to: '/broker/submissions', icon: '📋' },
          { label: 'My Profile',        to: '/profile',            icon: '👤' },
        ].map(({ label, to, icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-px transition-all duration-150"
          >
            <span className="text-xl">{icon}</span>
            <span className="text-xs font-medium text-gray-700">{label}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

// ── Buyer / Investor Dashboard ─────────────────────────────────────────────────
function BuyerDashboard({ firstName }: { firstName: string }) {
  const { data: saved, isLoading: savedLoading } = useQuery('saved-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
    return res.data.data
  })

  const { data: enquiries, isLoading: enquiriesLoading } = useQuery('my-enquiries', async () => {
    const res = await api.get<ApiResponse<Enquiry[]>>('/users/me/enquiries')
    return res.data.data
  })

  const { data: alerts } = useQuery('my-alerts', async () => {
    const res = await api.get<ApiResponse<Alert[]>>('/users/me/alerts')
    return res.data.data
  })

  const allSaved = saved ?? []
  const upcoming = allSaved
    .filter((p) => daysUntil(p.auction_date) >= 0)
    .sort((a, b) => a.auction_date.localeCompare(b.auction_date))

  const urgentCount  = upcoming.filter((p) => daysUntil(p.auction_date) <= 3).length
  const activeAlerts = (alerts ?? []).filter((a) => a.is_active).length
  const newEnquiries = (enquiries ?? []).filter((e) => e.status === 'new').length

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">

      {/* Hero welcome */}
      <div className="relative bg-primary-50 border border-primary/15 rounded-2xl p-6 sm:p-8 overflow-hidden">
        <div className="absolute -right-8 -top-8 w-40 h-40 bg-white/5 rounded-full" />
        <div className="absolute -right-2 top-16 w-24 h-24 bg-white/5 rounded-full" />
        <div className="relative">
          <p className="text-ink-400 text-sm font-medium mb-1">
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink-900">Welcome back, {firstName}!</h1>
          <p className="text-ink-500 mt-1 text-sm">
            {urgentCount > 0
              ? `${urgentCount} auction${urgentCount > 1 ? 's' : ''} coming up in the next 3 days — don't miss out.`
              : upcoming.length > 0
              ? `You have ${upcoming.length} upcoming auction${upcoming.length > 1 ? 's' : ''} saved.`
              : 'Browse new bank auction properties below.'}
          </p>
          <Link
            to="/properties"
            className="mt-4 inline-flex items-center gap-1.5 bg-primary text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-primary-600 transition-colors"
          >
            Browse Properties
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
            </svg>
          </Link>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Saved Properties"
          value={savedLoading ? '…' : allSaved.length}
          to="/saved"
          accent="bg-primary"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" />
            </svg>
          }
        />
        <StatCard
          label="Upcoming Auctions"
          value={savedLoading ? '…' : upcoming.length}
          to="/saved"
          accent="bg-gold-400"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
            </svg>
          }
        />
        <StatCard
          label="My Enquiries"
          value={enquiriesLoading ? '…' : (enquiries?.length ?? 0)}
          to="/enquiries"
          accent="bg-violet-500"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 0 1 .778-.332 48.294 48.294 0 0 0 5.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
            </svg>
          }
        />
        <StatCard
          label="Active Alerts"
          value={activeAlerts}
          to="/alerts"
          accent="bg-amber-500"
          icon={
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
            </svg>
          }
        />
      </div>

      {/* Notification pills */}
      {(urgentCount > 0 || newEnquiries > 0) && (
        <div className="flex flex-wrap gap-3">
          {urgentCount > 0 && (
            <Link to="/saved" className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-700 text-sm font-medium px-4 py-2.5 rounded-xl hover:bg-red-100 transition-colors">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              {urgentCount} auction{urgentCount > 1 ? 's' : ''} in ≤3 days
            </Link>
          )}
          {newEnquiries > 0 && (
            <Link to="/enquiries" className="flex items-center gap-2 bg-amber-50 border border-amber-100 text-amber-700 text-sm font-medium px-4 py-2.5 rounded-xl hover:bg-amber-100 transition-colors">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              {newEnquiries} new response{newEnquiries > 1 ? 's' : ''} from team
            </Link>
          )}
        </div>
      )}

      {/* Upcoming auctions */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-ink-900">Upcoming Auctions</h2>
          <Link to="/saved" className="text-xs text-primary hover:text-primary-600 font-medium">View all →</Link>
        </div>
        {savedLoading ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : upcoming.length === 0 ? (
          <div className="bg-gray-50 border border-dashed border-gray-200 rounded-2xl p-8 text-center">
            <p className="text-sm text-gray-500">No upcoming auctions saved.</p>
            <Link to="/properties" className="mt-2 inline-block text-sm text-primary hover:underline font-medium">Browse properties →</Link>
          </div>
        ) : (
          <div className="space-y-2">
            {upcoming.slice(0, 4).map((p) => {
              const days = daysUntil(p.auction_date)
              const urgent = days <= 3
              return (
                <Link
                  key={p.property_id}
                  to={`/properties/${p.property_id}`}
                  className={`group flex items-center gap-4 bg-white rounded-2xl border ${urgent ? 'border-red-100 bg-red-50/30' : 'border-gray-100'} p-4 shadow-sm hover:shadow-md hover:-translate-y-px transition-all duration-150`}
                >
                  <div className={`w-1 h-12 rounded-full flex-shrink-0 ${urgent ? 'bg-red-400' : days <= 7 ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                  {p.images?.[0] ? (
                    <img src={p.images[0]} alt={p.title} className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                      <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Z" />
                      </svg>
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-ink-900 truncate group-hover:text-primary transition-colors">{p.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{p.bank_name} · {p.city}, {p.state}</p>
                  </div>
                  <div className="text-right flex-shrink-0 space-y-1">
                    <p className="text-sm font-bold text-gray-900">{formatINRShort(p.reserve_price)}</p>
                    <UrgencyBadge dateStr={p.auction_date} />
                  </div>
                </Link>
              )
            })}
            {upcoming.length > 4 && (
              <Link to="/saved" className="block text-center text-xs text-gray-500 hover:text-primary py-2 font-medium">
                +{upcoming.length - 4} more saved properties →
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Recent enquiries */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-ink-900">Recent Enquiries</h2>
          <Link to="/enquiries" className="text-xs text-primary hover:text-primary-600 font-medium">View all →</Link>
        </div>
        {enquiriesLoading ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : (enquiries ?? []).length === 0 ? (
          <div className="bg-gray-50 border border-dashed border-gray-200 rounded-2xl p-8 text-center">
            <p className="text-sm text-gray-500">No enquiries yet.</p>
            <Link to="/properties" className="mt-2 inline-block text-sm text-primary hover:underline font-medium">Find a property to enquire about →</Link>
          </div>
        ) : (
          <div className="space-y-2">
            {(enquiries ?? []).slice(0, 3).map((e) => {
              const cfg = ENQUIRY_STATUS_CONFIG[e.status] ?? { label: e.status, cls: 'bg-gray-100 text-gray-500' }
              return (
                <div key={e.enquiry_id} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <Link to={`/properties/${e.property_id}`} className="text-xs text-primary hover:underline font-medium">
                        View Property →
                      </Link>
                      <p className="text-sm text-gray-700 mt-1 line-clamp-2">{e.message}</p>
                      {e.admin_notes && (
                        <div className="mt-2 flex items-start gap-2">
                          <div className="w-5 h-5 rounded-full bg-blue-600 flex-shrink-0 flex items-center justify-center mt-0.5">
                            <svg className="w-2.5 h-2.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z" />
                            </svg>
                          </div>
                          <p className="text-xs text-blue-800 bg-blue-50 rounded-lg px-3 py-1.5 flex-1">{e.admin_notes}</p>
                        </div>
                      )}
                    </div>
                    <div className="flex-shrink-0 text-right space-y-1">
                      <span className={`inline-block text-xs font-medium px-2.5 py-1 rounded-full ${cfg.cls}`}>{cfg.label}</span>
                      <p className="text-xs text-gray-400">{formatDate(e.created_at)}</p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Quick links */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Browse Properties', to: '/properties', icon: '🏠' },
          { label: 'Saved Properties',  to: '/saved',       icon: '🔖' },
          { label: 'My Alerts',         to: '/alerts',      icon: '🔔' },
          { label: 'My Profile',        to: '/profile',     icon: '👤' },
        ].map(({ label, to, icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl p-4 shadow-sm hover:shadow-md hover:-translate-y-px transition-all duration-150"
          >
            <span className="text-xl">{icon}</span>
            <span className="text-xs font-medium text-gray-700">{label}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

// ── Page entry point ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user } = useAuthStore()
  const firstName = user?.name?.split(' ')[0] ?? 'there'

  if (user?.role === 'BROKER') {
    return <BrokerDashboard firstName={firstName} />
  }

  return <BuyerDashboard firstName={firstName} />
}
