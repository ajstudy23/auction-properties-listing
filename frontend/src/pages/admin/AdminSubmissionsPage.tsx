import { useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Submission, SubmissionStatus, PropertyDocument } from '@/types'
import { formatDate } from '@/lib/utils'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import {
  FileCheck2, CheckCircle2, XCircle, Building2, ChevronDown, ChevronUp,
  MapPin, Banknote, Calendar, Image as ImageIcon, FileText, Play, User,
} from 'lucide-react'

const STATUS_BADGE: Record<string, 'green' | 'yellow' | 'red' | 'gray' | 'blue'> = {
  pending: 'yellow', approved: 'green', rejected: 'red', draft: 'gray',
}
const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending', approved: 'Approved', rejected: 'Rejected', draft: 'Draft',
}

function Detail({ label, value }: { label: string; value?: string | null | undefined }) {
  if (value == null || value === '') return null
  return (
    <div>
      <p className="text-xs text-slate-400 mb-0.5">{label}</p>
      <p className="text-sm text-slate-800 font-medium">{value}</p>
    </div>
  )
}

function SubmissionCard({ s, onApprove, onReject, approving, rejecting }: {
  s: Submission
  onApprove: (id: string, note?: string) => void
  onReject:  (id: string, note: string) => void
  approving: boolean
  rejecting: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const [note, setNote]         = useState('')
  const [lightbox, setLightbox] = useState<string | null>(null)

  const raw = (s.raw_property_data as Record<string, unknown>) ?? {}
  // Handle potential double-nesting from old form
  const d = (raw.raw_property_data && typeof raw.raw_property_data === 'object'
    ? raw.raw_property_data
    : raw) as Record<string, unknown>

  const sub = s as unknown as Record<string, unknown>
  const images    = ((sub.images    ?? []) as string[])
  const videos    = ((sub.videos    ?? []) as string[])
  const documents = ((sub.documents ?? []) as PropertyDocument[])

  return (
    <>
      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightbox(null)}
        >
          <img src={lightbox} alt="" className="max-h-full max-w-full rounded-lg object-contain" onClick={e => e.stopPropagation()} />
          <button onClick={() => setLightbox(null)} className="absolute top-4 right-4 text-white/80 hover:text-white text-2xl font-bold">✕</button>
        </div>
      )}

      <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden">
        {/* ── Header row ── */}
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
                <Building2 className="h-5 w-5 text-slate-500" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    {String(d.title || 'Untitled submission')}
                  </h3>
                  <Badge variant={STATUS_BADGE[s.status] ?? 'gray'}>
                    {STATUS_LABELS[s.status] ?? s.status}
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Building2 className="h-3 w-3" />{String(d.bank_name || '—')}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" />{String(d.city || '—')}, {String(d.state || '—')}
                  </span>
                  {d.reserve_price != null && (
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Banknote className="h-3 w-3" />₹{Number(d.reserve_price).toLocaleString('en-IN')}
                    </span>
                  )}
                  {d.auction_date != null && (
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />{String(d.auction_date)}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Submitted {formatDate(s.created_at)}
                  {images.length > 0 && (
                    <span className="ml-2 inline-flex items-center gap-1 text-slate-500">
                      <ImageIcon className="h-3 w-3" />{images.length} photo{images.length !== 1 ? 's' : ''}
                    </span>
                  )}
                  {documents.length > 0 && (
                    <span className="ml-2 inline-flex items-center gap-1 text-slate-500">
                      <FileText className="h-3 w-3" />{documents.length} doc{documents.length !== 1 ? 's' : ''}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <button
              onClick={() => setExpanded(e => !e)}
              className="flex-shrink-0 flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              {expanded ? <><ChevronUp className="h-3.5 w-3.5" />Less</> : <><ChevronDown className="h-3.5 w-3.5" />Details</>}
            </button>
          </div>

          {/* Admin note (non-pending) */}
          {s.admin_notes && s.status !== 'pending' && (
            <div className="mt-3 rounded-lg bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">
                <span className="font-medium text-slate-700">Admin note:</span> {s.admin_notes}
              </p>
            </div>
          )}
        </div>

        {/* ── Expanded detail ── */}
        {expanded && (
          <div className="border-t border-slate-100 px-5 py-4 space-y-5">

            {/* Images */}
            {images.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5" /> Photos ({images.length})
                </p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                  {images.map((url) => (
                    <button
                      key={url}
                      onClick={() => setLightbox(url)}
                      className="aspect-square overflow-hidden rounded-lg border border-slate-200 hover:border-slate-400 transition-colors"
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Videos */}
            {videos.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                  <Play className="h-3.5 w-3.5" /> Videos ({videos.length})
                </p>
                <div className="space-y-2">
                  {videos.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 hover:bg-slate-100 transition-colors text-sm text-blue-600 hover:underline">
                      <Play className="h-4 w-4 flex-shrink-0 text-slate-400" />
                      {decodeURIComponent(url.split('/').pop() ?? url)}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Documents */}
            {documents.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> Documents ({documents.length})
                </p>
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div key={doc.key} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                      <FileText className="h-4 w-4 flex-shrink-0 text-orange-500" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-700 truncate">{doc.name}</p>
                        <p className="text-xs text-slate-400 capitalize">{doc.doc_type?.replace(/_/g, ' ')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Property details grid */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Property Details</p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                <Detail label="Property Type" value={d.property_type ? String(d.property_type).replace(/_/g, ' ') : null} />
                <Detail label="Sub Type"       value={d.sub_type ? String(d.sub_type).replace(/_/g, ' ') : null} />
                <Detail label="Area"           value={d.area_sqft ? `${String(d.area_sqft)} sq ft` : null} />
                <Detail label="Reserve Price"  value={d.reserve_price != null ? `₹${Number(d.reserve_price).toLocaleString('en-IN')}` : null} />
                <Detail label="EMD Amount"     value={d.emd_amount != null ? `₹${Number(d.emd_amount).toLocaleString('en-IN')}` : null} />
                <Detail label="Auction Date"   value={d.auction_date ? String(d.auction_date) : null} />
                <Detail label="Auction Time"   value={d.auction_time ? String(d.auction_time) : null} />
                <Detail label="Auction Mode"   value={d.auction_mode ? String(d.auction_mode).toUpperCase() : null} />
                <Detail label="DRT / Case Ref" value={d.drt_case_ref ? String(d.drt_case_ref) : null} />
              </div>
            </div>

            {/* Location */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" /> Location
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                <Detail label="Address" value={d.address ? String(d.address) : null} />
                <Detail label="City"    value={d.city    ? String(d.city)    : null} />
                <Detail label="State"   value={d.state   ? String(d.state)   : null} />
                <Detail label="Pincode" value={d.pincode ? String(d.pincode) : null} />
              </div>
            </div>

            {/* Bank contact */}
            {(!!d.branch_name || !!d.contact_person || !!d.contact_phone) && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" /> Bank Contact
                </p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                  <Detail label="Branch"        value={d.branch_name    ? String(d.branch_name)    : null} />
                  <Detail label="Contact Person" value={d.contact_person ? String(d.contact_person) : null} />
                  <Detail label="Contact Phone"  value={d.contact_phone  ? String(d.contact_phone)  : null} />
                </div>
              </div>
            )}

            {/* Auction platform URL */}
            {!!d.auction_platform_url && (
              <div>
                <p className="text-xs text-slate-400 mb-0.5">Auction Platform</p>
                <a href={String(d.auction_platform_url)} target="_blank" rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:underline break-all">
                  {String(d.auction_platform_url)}
                </a>
              </div>
            )}

            {/* Description */}
            {!!d.description && (
              <div>
                <p className="text-xs text-slate-400 mb-1">Description</p>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{String(d.description)}</p>
              </div>
            )}
          </div>
        )}

        {/* ── Action area (pending only) ── */}
        {s.status === 'pending' && (
          <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 space-y-3">
            <textarea
              className="input text-sm resize-none"
              placeholder="Add notes (required for rejection, optional for approval)…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
            />
            <div className="flex gap-2">
              <button
                onClick={() => onApprove(s.submission_id, note)}
                disabled={approving}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve & Publish
              </button>
              <button
                onClick={() => onReject(s.submission_id, note)}
                disabled={rejecting}
                className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                Reject
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

export default function AdminSubmissionsPage() {
  const [statusFilter, setStatusFilter] = useState<SubmissionStatus | ''>('pending')
  const qc = useQueryClient()

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery(
    ['admin-submissions', statusFilter],
    async ({ pageParam }) => {
      const params: Record<string, string | undefined> = {}
      if (statusFilter) params.status = statusFilter
      if (pageParam)    params.page_token = pageParam
      const res = await api.get<ApiResponse<Submission[]>>('/admin/submissions', { params })
      return res.data
    },
    { getNextPageParam: (last) => last.meta.next_page_token ?? undefined },
  )

  const submissions = data?.pages.flatMap((p) => p.data) ?? []

  const { mutate: approve, isLoading: approving } = useMutation(
    async ({ id, note }: { id: string; note?: string }) => {
      await api.post(`/admin/submissions/${id}/approve`, { admin_notes: note })
    },
    { onSuccess: () => qc.invalidateQueries('admin-submissions') },
  )

  const { mutate: reject, isLoading: rejecting } = useMutation(
    async ({ id, note }: { id: string; note: string }) => {
      if (!note.trim()) throw new Error('Rejection reason is required')
      await api.post(`/admin/submissions/${id}/reject`, { admin_notes: note })
    },
    { onSuccess: () => qc.invalidateQueries('admin-submissions') },
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Broker Submissions</h1>
          <p className="mt-1 text-sm text-slate-500">Review and publish broker-submitted properties</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {(['', 'pending', 'approved', 'rejected', 'draft'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s as SubmissionStatus | '')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                statusFilter === s
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {s === '' ? 'All' : STATUS_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : submissions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 py-16 text-center">
          <FileCheck2 className="mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">
            No {statusFilter ? STATUS_LABELS[statusFilter].toLowerCase() : ''} submissions
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {submissions.map((s) => (
            <SubmissionCard
              key={s.submission_id}
              s={s}
              onApprove={(id, note) => approve({ id, note })}
              onReject={(id, note) => reject({ id, note })}
              approving={approving}
              rejecting={rejecting}
            />
          ))}
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center">
          <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="btn-secondary">
            {isFetchingNextPage ? <Spinner /> : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}
