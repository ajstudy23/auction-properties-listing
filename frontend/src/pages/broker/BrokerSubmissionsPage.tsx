import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Submission, Property } from '@/types'
import { formatDate, formatINRShort } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<string, { label: string; cls: string; dot: string; bar: string }> = {
  draft:    { label: 'Draft',    cls: 'bg-gray-100 text-gray-600',    dot: 'bg-gray-400',    bar: 'bg-gray-300' },
  pending:  { label: 'Pending',  cls: 'bg-amber-100 text-amber-700',  dot: 'bg-amber-400',   bar: 'bg-amber-400' },
  approved: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500', bar: 'bg-emerald-500' },
  rejected: { label: 'Rejected', cls: 'bg-red-100 text-red-700',      dot: 'bg-red-400',     bar: 'bg-red-400' },
}

// ── Withdraw confirmation modal ───────────────────────────────────────────────
function WithdrawModal({ title, onConfirm, onCancel, isLoading }: {
  title: string
  onConfirm: () => void
  onCancel: () => void
  isLoading: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200">
        <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
          </svg>
        </div>
        <h3 className="text-base font-semibold text-gray-900 text-center">Withdraw Submission?</h3>
        <p className="text-sm text-gray-500 text-center mt-1 mb-5">
          "<span className="font-medium">{title}</span>" will be permanently deleted and cannot be recovered.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={onCancel} className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isLoading ? <Spinner className="w-4 h-4" /> : 'Withdraw'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Detail section ────────────────────────────────────────────────────────────
function DetailRow({ label, value }: { label: string; value?: unknown }) {
  if (value === undefined || value === null || value === '') return null
  return (
    <div className="flex gap-3">
      <span className="text-xs text-gray-400 w-32 flex-shrink-0 pt-0.5">{label}</span>
      <span className="text-xs text-gray-700 font-medium">{String(value)}</span>
    </div>
  )
}

// ── Submission card ───────────────────────────────────────────────────────────
function SubmissionCard({
  s,
  onWithdraw,
}: {
  s: Submission
  onWithdraw: (id: string, title: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const d = s.raw_property_data as Partial<Property> & Record<string, unknown>
  const title = d.title as string | undefined ?? 'Untitled submission'
  const cfg = STATUS_CONFIG[s.status] ?? STATUS_CONFIG.draft
  const images = (d.images ?? []) as string[]
  const videos = (d.videos ?? []) as unknown[]
  const documents = (d.documents ?? []) as unknown[]

  return (
    <div className="group relative bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:-translate-y-px transition-all duration-150 overflow-hidden">
      {/* Status bar */}
      <div className={`absolute inset-x-0 top-0 h-0.5 ${cfg.bar}`} />

      <div className="p-5">
        <div className="flex items-start gap-4">
          {/* Thumbnail */}
          {images[0] ? (
            <img
              src={images[0]}
              alt={title}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover flex-shrink-0"
            />
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
              <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12" />
              </svg>
            </div>
          )}

          <div className="flex-1 min-w-0">
            {/* Title + status */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-gray-900 leading-snug">{title}</h3>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full ${cfg.cls}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                    {cfg.label}
                  </span>
                  {!!d.property_type && (
                    <span className="text-xs text-gray-500 capitalize">{String(d.property_type)}</span>
                  )}
                  {!!d.city && !!d.state && (
                    <span className="text-xs text-gray-500">{String(d.city)}, {String(d.state)}</span>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 flex-shrink-0">
                {(s.status === 'pending' || s.status === 'draft') && (
                  <>
                    <Link
                      to={`/broker/submit?edit=${s.submission_id}`}
                      className="text-xs font-medium text-gray-600 border border-gray-200 px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      Edit
                    </Link>
                    <button
                      onClick={() => onWithdraw(s.submission_id, title)}
                      className="text-xs font-medium text-red-500 border border-red-100 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
                    >
                      Withdraw
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Pricing + meta */}
            <div className="flex flex-wrap items-center gap-4 mt-3">
              {!!d.reserve_price && (
                <div>
                  <p className="text-xs text-gray-400">Reserve</p>
                  <p className="text-sm font-bold text-gray-900">{formatINRShort(d.reserve_price as number)}</p>
                </div>
              )}
              {!!d.auction_date && (
                <div>
                  <p className="text-xs text-gray-400">Auction Date</p>
                  <p className="text-sm font-medium text-gray-700">{formatDate(String(d.auction_date))}</p>
                </div>
              )}
              {!!d.bank_name && (
                <div>
                  <p className="text-xs text-gray-400">Bank</p>
                  <p className="text-sm font-medium text-gray-700">{String(d.bank_name)}</p>
                </div>
              )}
            </div>

            {/* Media counts */}
            <div className="flex items-center gap-3 mt-3">
              <span className="text-xs text-gray-400 flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
                </svg>
                {images.length} photo{images.length !== 1 ? 's' : ''}
              </span>
              {videos.length > 0 && (
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z" />
                  </svg>
                  {videos.length} video{videos.length !== 1 ? 's' : ''}
                </span>
              )}
              {documents.length > 0 && (
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                  </svg>
                  {documents.length} doc{documents.length !== 1 ? 's' : ''}
                </span>
              )}
              <span className="text-xs text-gray-400">Submitted {formatDate(s.created_at)}</span>
            </div>
          </div>
        </div>

        {/* Admin note banner */}
        {s.admin_notes && (
          <div className={`mt-4 flex items-start gap-3 rounded-xl p-3 ${
            s.status === 'approved' ? 'bg-emerald-50 border border-emerald-100' :
            s.status === 'rejected' ? 'bg-red-50 border border-red-100' :
            'bg-amber-50 border border-amber-100'
          }`}>
            <svg className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
              s.status === 'approved' ? 'text-emerald-600' :
              s.status === 'rejected' ? 'text-red-600' : 'text-amber-600'
            }`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 0 1 .865-.501 48.172 48.172 0 0 0 3.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
            </svg>
            <div>
              <p className={`text-xs font-semibold mb-0.5 ${
                s.status === 'approved' ? 'text-emerald-700' :
                s.status === 'rejected' ? 'text-red-700' : 'text-amber-700'
              }`}>Admin Note</p>
              <p className={`text-xs ${
                s.status === 'approved' ? 'text-emerald-800' :
                s.status === 'rejected' ? 'text-red-800' : 'text-amber-800'
              }`}>{s.admin_notes}</p>
            </div>
          </div>
        )}

        {/* Published link */}
        {s.linked_property_id && (
          <div className="mt-3 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <Link
              to={`/properties/${s.linked_property_id}`}
              className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline"
            >
              View published listing →
            </Link>
          </div>
        )}

        {/* Expand toggle */}
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-4 w-full flex items-center justify-center gap-1.5 text-xs text-gray-500 hover:text-gray-700 py-1.5 border-t border-gray-100 transition-colors"
        >
          {expanded ? 'Hide details' : 'Show full details'}
          <svg className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
          </svg>
        </button>

        {/* Expanded detail */}
        {expanded && (
          <div className="mt-3 pt-3 border-t border-gray-100 space-y-4">
            {/* Property details */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Property Details</p>
              <div className="space-y-1.5">
                <DetailRow label="Type" value={d.property_type} />
                <DetailRow label="Sub-type" value={d.sub_type} />
                <DetailRow label="Area" value={d.area_sqft ? `${d.area_sqft} sq.ft` : undefined} />
                <DetailRow label="Floor" value={d.floor} />
                <DetailRow label="Possession" value={d.possession_status} />
                <DetailRow label="Property Age" value={d.property_age_years ? `${d.property_age_years} years` : undefined} />
              </div>
            </div>

            {/* Auction details */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Auction Details</p>
              <div className="space-y-1.5">
                <DetailRow label="Reserve Price" value={d.reserve_price ? formatINRShort(d.reserve_price as number) : undefined} />
                <DetailRow label="EMD Amount" value={d.emd_amount ? formatINRShort(d.emd_amount as number) : undefined} />
                <DetailRow label="Auction Date" value={d.auction_date ? formatDate(String(d.auction_date)) : undefined} />
                <DetailRow label="Auction Time" value={d.auction_time} />
                <DetailRow label="Mode" value={d.auction_mode} />
              </div>
            </div>

            {/* Location */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Location</p>
              <div className="space-y-1.5">
                <DetailRow label="Address" value={d.address} />
                <DetailRow label="City" value={d.city} />
                <DetailRow label="State" value={d.state} />
                <DetailRow label="Pincode" value={d.pincode} />
              </div>
            </div>

            {/* Bank */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Bank / Lender</p>
              <div className="space-y-1.5">
                <DetailRow label="Bank" value={d.bank_name} />
                <DetailRow label="Branch" value={d.branch_name} />
                <DetailRow label="Contact Person" value={d.contact_person} />
                <DetailRow label="Contact Phone" value={d.contact_phone} />
                <DetailRow label="DRT Case Ref" value={d.drt_case_ref} />
              </div>
            </div>

            {!!d.description && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Description</p>
                <p className="text-xs text-gray-700 leading-relaxed">{String(d.description)}</p>
              </div>
            )}

            {/* Images */}
            {images.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Photos ({images.length})</p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {images.map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt={`Photo ${i + 1}`}
                      className="h-20 w-28 rounded-lg object-cover flex-shrink-0"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function BrokerSubmissionsPage() {
  const qc = useQueryClient()
  const [withdrawTarget, setWithdrawTarget] = useState<{ id: string; title: string } | null>(null)

  const { data, isLoading } = useQuery('my-submissions', async () => {
    const res = await api.get<ApiResponse<Submission[]>>('/submissions')
    return res.data.data
  })

  const { mutate: withdraw, isLoading: isWithdrawing } = useMutation(
    async (id: string) => { await api.delete(`/submissions/${id}`) },
    {
      onSuccess: () => {
        qc.invalidateQueries('my-submissions')
        setWithdrawTarget(null)
      },
    },
  )

  const submissions = data ?? []
  const counts = {
    pending:  submissions.filter((s) => s.status === 'pending').length,
    approved: submissions.filter((s) => s.status === 'approved').length,
    rejected: submissions.filter((s) => s.status === 'rejected').length,
    draft:    submissions.filter((s) => s.status === 'draft').length,
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">My Submissions</h1>
          <p className="text-sm text-gray-500 mt-0.5">Properties you've submitted for admin review.</p>
        </div>
        <Link
          to="/broker/submit"
          className="flex items-center gap-1.5 bg-emerald-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl hover:bg-emerald-700 transition-colors flex-shrink-0"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Submit Property
        </Link>
      </div>

      {/* Status summary */}
      {submissions.length > 0 && (
        <div className="grid grid-cols-4 gap-3 mb-6">
          {[
            { label: 'Draft',    count: counts.draft,    cls: 'text-gray-600',    bg: 'bg-gray-50 border-gray-100' },
            { label: 'Pending',  count: counts.pending,  cls: 'text-amber-700',   bg: 'bg-amber-50 border-amber-100' },
            { label: 'Approved', count: counts.approved, cls: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-100' },
            { label: 'Rejected', count: counts.rejected, cls: 'text-red-700',     bg: 'bg-red-50 border-red-100' },
          ].map(({ label, count, cls, bg }) => (
            <div key={label} className={`rounded-xl border p-3 text-center ${bg}`}>
              <p className={`text-xl font-bold ${cls}`}>{count}</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
      ) : submissions.length === 0 ? (
        <EmptyState
          title="No submissions yet"
          description="Submit a bank auction property and our team will review and publish it within 24 hours."
          action={<Link to="/broker/submit" className="btn-primary">Submit your first property</Link>}
        />
      ) : (
        <div className="space-y-4">
          {submissions.map((s) => (
            <SubmissionCard
              key={s.submission_id}
              s={s}
              onWithdraw={(id, title) => setWithdrawTarget({ id, title })}
            />
          ))}
        </div>
      )}

      {/* Withdraw modal */}
      {withdrawTarget && (
        <WithdrawModal
          title={withdrawTarget.title}
          onConfirm={() => withdraw(withdrawTarget.id)}
          onCancel={() => setWithdrawTarget(null)}
          isLoading={isWithdrawing}
        />
      )}
    </div>
  )
}
