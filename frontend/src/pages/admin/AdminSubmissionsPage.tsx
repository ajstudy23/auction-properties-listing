import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Submission, SubmissionStatus, PropertyDocument, UserProfile } from '@/types'
import { formatDate, formatINR, formatINRShort } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import clsx from 'clsx'
import {
  FileCheck2, CheckCircle2, XCircle, Building2, ChevronDown, ChevronUp,
  MapPin, Calendar, ImageIcon, FileText, Video, User as UserIcon,
  ExternalLink, Download, Clock, X, Maximize2, ChevronLeft,
  ChevronRight, AlertTriangle, Landmark, Tag, Ruler, Layers,
  Globe, Hash, Phone, Mail, CheckSquare, FileX, Inbox,
} from 'lucide-react'

// ─── Status config ────────────────────────────────────────────────────────────

const STATUSES = [
  { key: 'pending'  as SubmissionStatus, label: 'Pending',  bar: 'bg-amber-400',   pill: 'bg-amber-50  text-amber-700  ring-amber-200',   Icon: Clock       },
  { key: 'approved' as SubmissionStatus, label: 'Approved', bar: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200', Icon: CheckSquare },
  { key: 'rejected' as SubmissionStatus, label: 'Rejected', bar: 'bg-red-400',     pill: 'bg-red-50    text-red-600    ring-red-200',      Icon: FileX       },
  { key: 'draft'    as SubmissionStatus, label: 'Draft',    bar: 'bg-slate-300',   pill: 'bg-slate-100 text-slate-500  ring-slate-200',    Icon: FileText    },
]
const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.key, s]))

const AUCTION_MODE_LABEL: Record<string, string> = {
  physical: 'Physical', online: 'Online', sarfaesi: 'SARFAESI',
}

// ─── Lightbox ─────────────────────────────────────────────────────────────────

function Lightbox({ images, index: init, onClose }: {
  images: string[]; index: number; onClose(): void
}) {
  const [i, setI] = useState(init)
  const prev = () => setI((c) => (c - 1 + images.length) % images.length)
  const next = () => setI((c) => (c + 1) % images.length)
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95"
      tabIndex={0}
      autoFocus
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft')  prev()
        if (e.key === 'ArrowRight') next()
        if (e.key === 'Escape')     onClose()
      }}
    >
      <button onClick={onClose} className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
        <X className="h-5 w-5" />
      </button>
      <div className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white/80">
        {i + 1} / {images.length}
      </div>
      {images.length > 1 && (
        <button onClick={prev} className="absolute left-3 sm:left-6 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}
      <img src={images[i]} alt="" className="max-h-[85vh] max-w-[88vw] rounded-lg object-contain shadow-2xl" />
      {images.length > 1 && (
        <button onClick={next} className="absolute right-3 sm:right-6 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
          <ChevronRight className="h-6 w-6" />
        </button>
      )}
      {images.length > 1 && (
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5 overflow-x-auto px-4">
          {images.map((img, idx) => (
            <button key={idx} onClick={() => setI(idx)}
              className={clsx('h-12 w-12 flex-shrink-0 overflow-hidden rounded-lg ring-2 transition-all',
                idx === i ? 'ring-white opacity-100' : 'ring-transparent opacity-40 hover:opacity-70')}>
              <img src={img} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Approval confirmation modal ──────────────────────────────────────────────

function ApproveModal({ title, note, onNote, onConfirm, onCancel, loading }: {
  title: string; note: string
  onNote(v: string): void; onConfirm(): void; onCancel(): void; loading: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden">
        <div className="p-6">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100">
            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
          </div>
          <h3 className="text-center text-base font-bold text-slate-900">Approve & Publish?</h3>
          <p className="mt-1 text-center text-sm text-slate-500">
            <span className="font-semibold text-slate-700 block line-clamp-2">"{title}"</span>
            This will create a live Active listing immediately.
          </p>
          <div className="mt-4">
            <label className="label">Note for broker <span className="font-normal text-slate-400">(optional)</span></label>
            <textarea
              className="input w-full resize-none text-sm"
              rows={2}
              placeholder="e.g. Great submission, listing is now live."
              value={note}
              onChange={(e) => onNote(e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
          <button onClick={onCancel} className="px-4 py-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
          >
            {loading ? <Spinner className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            {loading ? 'Publishing…' : 'Approve & Publish'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Detail row ───────────────────────────────────────────────────────────────

function DetailRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value?: unknown }) {
  if (value == null || value === '') return null
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-slate-50 last:border-0">
      <div className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md bg-slate-100">
        <Icon className="h-3 w-3 text-slate-500" />
      </div>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="mt-0.5 text-sm font-medium text-slate-800">{String(value)}</p>
      </div>
    </div>
  )
}

function SectionBlock({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-50 ring-1 ring-slate-100 overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-white px-4 py-3">
        <Icon className="h-3.5 w-3.5 text-slate-400" />
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</p>
      </div>
      <div className="px-4 py-1">{children}</div>
    </div>
  )
}

// ─── Submission card ──────────────────────────────────────────────────────────

function SubmissionCard({ s, onApprove, onReject, approving, rejecting }: {
  s: Submission
  onApprove(id: string, note: string): void
  onReject(id: string, note: string): void
  approving: boolean
  rejecting: boolean
}) {
  const [expanded,      setExpanded]      = useState(false)
  const [rejectNote,    setRejectNote]    = useState('')
  const [rejectError,   setRejectError]   = useState('')
  const [showApprove,   setShowApprove]   = useState(false)
  const [approveNote,   setApproveNote]   = useState('')
  const [lightboxIdx,   setLightboxIdx]   = useState<number | null>(null)
  const rejectRef = useRef<HTMLTextAreaElement>(null)

  // Broker info
  const { data: broker } = useQuery<UserProfile>(
    ['user', s.broker_id],
    async () => {
      const res = await api.get<ApiResponse<UserProfile>>(`/users/${s.broker_id}`)
      return res.data.data
    },
    { staleTime: 5 * 60_000 },
  )

  const raw = (s.raw_property_data as Record<string, unknown>) ?? {}
  const d = (raw.raw_property_data && typeof raw.raw_property_data === 'object'
    ? raw.raw_property_data : raw) as Record<string, unknown>

  const sub      = s as unknown as Record<string, unknown>
  const images   = (sub.images    ?? []) as string[]
  const videos   = (sub.videos    ?? []) as string[]
  const documents = (sub.documents ?? []) as PropertyDocument[]

  const sm     = STATUS_MAP[s.status] ?? STATUS_MAP.pending
  const isPending  = s.status === 'pending'
  const isApproved = s.status === 'approved'
  const isRejected = s.status === 'rejected'

  const brokerInitials = broker?.full_name
    ? broker.full_name.split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2)
    : broker?.email?.[0]?.toUpperCase() ?? 'B'

  const handleReject = () => {
    if (!rejectNote.trim()) { setRejectError('A reason is required to reject a submission.'); return }
    setRejectError('')
    onReject(s.submission_id, rejectNote)
  }

  const handleApprove = () => {
    onApprove(s.submission_id, approveNote)
    setShowApprove(false)
    setApproveNote('')
  }

  useEffect(() => {
    if (rejectNote) setRejectError('')
  }, [rejectNote])

  return (
    <>
      {lightboxIdx !== null && (
        <Lightbox images={images} index={lightboxIdx} onClose={() => setLightboxIdx(null)} />
      )}
      {showApprove && (
        <ApproveModal
          title={String(d.title || 'Untitled')}
          note={approveNote}
          onNote={setApproveNote}
          onConfirm={handleApprove}
          onCancel={() => setShowApprove(false)}
          loading={approving}
        />
      )}

      <div className={clsx(
        'group relative flex items-stretch gap-0 rounded-2xl bg-white ring-1 ring-slate-200/80',
        'transition-all duration-150 hover:ring-slate-300 hover:shadow-md hover:shadow-slate-100',
        isPending && 'ring-amber-200/60',
      )}>
        {/* Status bar */}
        <div className={clsx('w-1 flex-shrink-0 rounded-l-2xl', sm.bar)} />

        <div className="flex-1 min-w-0 px-4 py-4 sm:px-5">

          {/* ── Top row ── */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            {/* Left: image thumb + title + meta */}
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {images[0] ? (
                <button onClick={() => setLightboxIdx(0)}
                  className="flex-shrink-0 h-14 w-14 overflow-hidden rounded-xl ring-1 ring-slate-200 hover:ring-blue-300 transition-all group/img">
                  <img src={images[0]} alt="" className="h-full w-full object-cover group-hover/img:scale-105 transition-transform" />
                </button>
              ) : (
                <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100 ring-1 ring-slate-200">
                  <Building2 className="h-6 w-6 text-slate-300" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-1">
                    {String(d.title || 'Untitled submission')}
                  </h3>
                  <span className={clsx('flex-shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1', sm.pill)}>
                    {sm.label}
                  </span>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                  {!!d.property_type && (
                    <span className="flex items-center gap-1 font-semibold capitalize text-slate-600">
                      <Tag className="h-3 w-3" />{String(d.property_type)}
                    </span>
                  )}
                  {!!d.bank_name && (
                    <span className="flex items-center gap-1">
                      <Landmark className="h-3 w-3" />{String(d.bank_name)}
                    </span>
                  )}
                  {!!d.city && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3" />{String(d.city)}, {String(d.state || '')}
                    </span>
                  )}
                  {d.reserve_price != null && (
                    <span className="flex items-center gap-1 font-bold text-slate-800">
                      {formatINRShort(Number(d.reserve_price))}
                    </span>
                  )}
                  {!!d.auction_date && (
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />{String(d.auction_date)}
                    </span>
                  )}
                </div>

                {/* Broker info */}
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[9px] font-bold text-blue-700 flex-shrink-0">
                    {brokerInitials}
                  </div>
                  <span className="text-xs text-slate-500">
                    {broker?.full_name || broker?.email || 'Broker'}
                    {broker?.email && broker?.full_name && (
                      <a href={`mailto:${broker.email}`} className="ml-1.5 text-slate-400 hover:text-blue-600 transition-colors">
                        {broker.email}
                      </a>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-300">·</span>
                  <span className="text-[10px] text-slate-400">{formatDate(s.created_at)}</span>
                </div>

                {/* Media counts */}
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {images.length > 0 && (
                    <span className="flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      <ImageIcon className="h-2.5 w-2.5" />{images.length} photo{images.length !== 1 ? 's' : ''}
                    </span>
                  )}
                  {videos.length > 0 && (
                    <span className="flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      <Video className="h-2.5 w-2.5" />{videos.length} video{videos.length !== 1 ? 's' : ''}
                    </span>
                  )}
                  {documents.length > 0 && (
                    <span className="flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      <FileText className="h-2.5 w-2.5" />{documents.length} doc{documents.length !== 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: toggle */}
            <button
              onClick={() => setExpanded((e) => !e)}
              className={clsx(
                'flex flex-shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all',
                expanded
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700',
              )}
            >
              {expanded ? <><ChevronUp className="h-3.5 w-3.5" />Less</> : <><ChevronDown className="h-3.5 w-3.5" />Details</>}
            </button>
          </div>

          {/* ── Admin note (approved/rejected) ── */}
          {s.admin_notes && !isPending && (
            <div className={clsx(
              'mt-3 flex items-start gap-2.5 rounded-xl px-4 py-3 ring-1',
              isApproved ? 'bg-emerald-50 ring-emerald-200' : 'bg-red-50 ring-red-200',
            )}>
              {isApproved
                ? <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-emerald-600 mt-0.5" />
                : <XCircle className="h-4 w-4 flex-shrink-0 text-red-500 mt-0.5" />}
              <div>
                <p className={clsx('text-xs font-bold uppercase tracking-wide', isApproved ? 'text-emerald-700' : 'text-red-600')}>
                  {isApproved ? 'Approval Note' : 'Rejection Reason'}
                </p>
                <p className={clsx('mt-0.5 text-sm', isApproved ? 'text-emerald-800' : 'text-red-700')}>
                  {s.admin_notes}
                </p>
              </div>
            </div>
          )}

          {/* Approved → link to property */}
          {isApproved && s.linked_property_id && (
            <div className="mt-3">
              <Link
                to={`/admin/properties/${s.linked_property_id}`}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100"
              >
                <Building2 className="h-3.5 w-3.5" />
                View Published Property
                <ExternalLink className="h-3 w-3 opacity-60" />
              </Link>
            </div>
          )}

          {/* ── Expanded details ── */}
          {expanded && (
            <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">

              {/* Gallery */}
              {images.length > 0 && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    <ImageIcon className="h-3.5 w-3.5" /> Photos ({images.length})
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {images.map((url, idx) => (
                      <button
                        key={url}
                        onClick={() => setLightboxIdx(idx)}
                        className="group/thumb relative aspect-square overflow-hidden rounded-xl ring-1 ring-slate-200 transition-all hover:ring-blue-300 hover:shadow-md"
                      >
                        <img src={url} alt="" className="h-full w-full object-cover transition-transform group-hover/thumb:scale-105" />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover/thumb:bg-black/20">
                          <Maximize2 className="h-4 w-4 text-white opacity-0 transition-opacity group-hover/thumb:opacity-100" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Videos */}
              {videos.length > 0 && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    <Video className="h-3.5 w-3.5" /> Videos ({videos.length})
                  </p>
                  <div className="space-y-2">
                    {videos.map((url, idx) => (
                      <a key={url} href={url} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-blue-600 transition-colors hover:bg-blue-50 hover:border-blue-200">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-blue-100">
                          <Video className="h-4 w-4 text-blue-600" />
                        </div>
                        <span className="flex-1 truncate text-slate-700">Video {idx + 1}</span>
                        <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 text-slate-300" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Documents */}
              {documents.length > 0 && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    <FileText className="h-3.5 w-3.5" /> Documents ({documents.length})
                  </p>
                  <div className="space-y-2">
                    {documents.map((doc) => (
                      <div key={doc.key} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-red-100 text-[9px] font-bold text-red-700">
                          PDF
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-800 truncate">{doc.name}</p>
                          <p className="text-xs text-slate-400 capitalize">{doc.doc_type?.replace(/_/g, ' ')}</p>
                        </div>
                        <Download className="h-3.5 w-3.5 text-slate-300" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Property details in sections */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SectionBlock title="Auction" icon={Calendar}>
                  <DetailRow icon={Calendar}  label="Auction Date"  value={d.auction_date ? String(d.auction_date) : null} />
                  <DetailRow icon={Clock}     label="Auction Time"  value={d.auction_time ? String(d.auction_time) : null} />
                  <DetailRow icon={Tag}       label="Mode"          value={d.auction_mode ? AUCTION_MODE_LABEL[String(d.auction_mode)] ?? String(d.auction_mode) : null} />
                  {!!d.auction_platform_url && (
                    <div className="flex items-start gap-3 py-2.5">
                      <div className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md bg-slate-100">
                        <Globe className="h-3 w-3 text-slate-500" />
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Platform URL</p>
                        <a href={String(d.auction_platform_url)} target="_blank" rel="noopener noreferrer"
                          className="mt-0.5 flex items-center gap-1 text-xs text-blue-600 hover:underline break-all">
                          {String(d.auction_platform_url)} <ExternalLink className="h-3 w-3 flex-shrink-0" />
                        </a>
                      </div>
                    </div>
                  )}
                </SectionBlock>

                <SectionBlock title="Property" icon={Building2}>
                  <DetailRow icon={Tag}       label="Type"         value={d.property_type ? String(d.property_type).replace(/_/g, ' ') : null} />
                  <DetailRow icon={Tag}       label="Sub Type"     value={d.sub_type ? String(d.sub_type).replace(/_/g, ' ') : null} />
                  <DetailRow icon={Ruler}     label="Area"         value={d.area_sqft ? `${Number(d.area_sqft).toLocaleString()} sq ft` : null} />
                  <DetailRow icon={Layers}    label="Floor"        value={d.floor != null ? String(d.floor) : null} />
                  <DetailRow icon={Hash}      label="DRT / Case"   value={d.drt_case_ref ? String(d.drt_case_ref) : null} />
                </SectionBlock>

                <SectionBlock title="Pricing" icon={Landmark}>
                  <DetailRow icon={Landmark}  label="Reserve Price" value={d.reserve_price != null ? formatINR(Number(d.reserve_price)) : null} />
                  <DetailRow icon={Landmark}  label="EMD Amount"    value={d.emd_amount != null ? formatINR(Number(d.emd_amount)) : null} />
                </SectionBlock>

                <SectionBlock title="Location" icon={MapPin}>
                  <DetailRow icon={MapPin}    label="Address"  value={d.address ? String(d.address) : null} />
                  <DetailRow icon={MapPin}    label="City"     value={d.city    ? String(d.city)    : null} />
                  <DetailRow icon={MapPin}    label="State"    value={d.state   ? String(d.state)   : null} />
                  <DetailRow icon={Hash}      label="Pincode"  value={d.pincode ? String(d.pincode) : null} />
                </SectionBlock>

                {(!!d.branch_name || !!d.contact_person || !!d.contact_phone) && (
                  <SectionBlock title="Bank Contact" icon={UserIcon}>
                    <DetailRow icon={Building2}  label="Branch"  value={d.branch_name    ? String(d.branch_name)    : null} />
                    <DetailRow icon={UserIcon}   label="Contact" value={d.contact_person ? String(d.contact_person) : null} />
                    <DetailRow icon={Phone}      label="Phone"   value={d.contact_phone  ? String(d.contact_phone)  : null} />
                  </SectionBlock>
                )}

                {!!d.description && (
                  <SectionBlock title="Description" icon={FileText}>
                    <p className="py-2 text-sm leading-relaxed text-slate-700 whitespace-pre-line">{String(d.description)}</p>
                  </SectionBlock>
                )}
              </div>
            </div>
          )}

          {/* ── Action area (pending only) ── */}
          {isPending && (
            <div className="mt-4 space-y-3 border-t border-amber-100 pt-4">
              {/* Reject note */}
              <div>
                <label className="label flex items-center gap-1.5 text-xs">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Rejection reason
                  <span className="font-normal text-slate-400">(required only if rejecting)</span>
                </label>
                <textarea
                  ref={rejectRef}
                  rows={2}
                  className={clsx('input w-full resize-none text-sm', rejectError && 'input-error')}
                  placeholder="Explain why this submission is being rejected…"
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                />
                {rejectError && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-red-600">
                    <AlertTriangle className="h-3 w-3" />{rejectError}
                  </p>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setShowApprove(true)}
                  disabled={approving}
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-emerald-700 hover:shadow-md disabled:opacity-50 active:scale-[0.98]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve & Publish
                </button>
                <button
                  onClick={handleReject}
                  disabled={rejecting}
                  className="flex items-center gap-2 rounded-xl border-2 border-red-200 bg-white px-5 py-2.5 text-sm font-bold text-red-600 transition-all hover:border-red-300 hover:bg-red-50 disabled:opacity-50 active:scale-[0.98]"
                >
                  {rejecting ? <Spinner className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {rejecting ? 'Rejecting…' : 'Reject'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

// ─── Status counts ────────────────────────────────────────────────────────────

function useSubmissionCounts() {
  return Object.fromEntries(
    STATUSES.map(({ key }) => [
      key,
      // eslint-disable-next-line react-hooks/rules-of-hooks
      useQuery(
        ['submission-count', key],
        async () => {
          const res = await api.get<ApiResponse<Submission[]>>('/admin/submissions', { params: { status: key, limit: 1 } })
          return res.data.meta.total_count ?? 0
        },
        { staleTime: 30_000 },
      ).data ?? null,
    ])
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AdminSubmissionsPage() {
  const [tab, setTab] = useState<SubmissionStatus | ''>('pending')
  const qc = useQueryClient()
  const counts = useSubmissionCounts()

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery(
      ['admin-submissions', tab],
      async ({ pageParam }) => {
        const params: Record<string, string | undefined> = {}
        if (tab)       params.status     = tab
        if (pageParam) params.page_token = pageParam
        const res = await api.get<ApiResponse<Submission[]>>('/admin/submissions', { params })
        return res.data
      },
      { getNextPageParam: (last) => last.meta.next_page_token ?? undefined },
    )

  const submissions = data?.pages.flatMap((p) => p.data) ?? []

  const { mutate: approve, isLoading: approving } = useMutation(
    ({ id, note }: { id: string; note: string }) =>
      api.post(`/admin/submissions/${id}/approve`, { admin_notes: note || undefined }),
    {
      onSuccess: () => {
        qc.invalidateQueries('admin-submissions')
        qc.invalidateQueries('submission-count')
      },
    },
  )

  const { mutate: reject, isLoading: rejecting } = useMutation(
    ({ id, note }: { id: string; note: string }) =>
      api.post(`/admin/submissions/${id}/reject`, { admin_notes: note }),
    {
      onSuccess: () => {
        qc.invalidateQueries('admin-submissions')
        qc.invalidateQueries('submission-count')
      },
    },
  )

  const pendingCount = counts.pending

  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Broker Submissions</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Review and publish properties submitted by brokers
            {pendingCount != null && pendingCount > 0 && (
              <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                {pendingCount} pending review
              </span>
            )}
          </p>
        </div>
      </div>

      {/* ── Status tabs ── */}
      <div className="flex gap-1.5 rounded-2xl bg-slate-100/80 p-1.5">
        <button
          onClick={() => setTab('')}
          className={clsx(
            'flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all',
            tab === '' ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/60' : 'text-slate-500 hover:text-slate-700',
          )}
        >
          <Inbox className="h-3.5 w-3.5" />
          All
        </button>
        {STATUSES.map(({ key, label, Icon, pill }) => {
          const count = counts[key]
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={clsx(
                'flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all',
                tab === key ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/60' : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {count != null && count > 0 && (
                <span className={clsx('rounded-full px-1.5 py-0.5 text-[9px] font-bold ring-1',
                  tab === key ? pill : 'bg-slate-200 text-slate-500 ring-slate-300')}>
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* ── Content ── */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Spinner className="h-8 w-8 text-blue-600" />
          <p className="text-sm text-slate-400">Loading submissions…</p>
        </div>
      ) : submissions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white py-20 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
            <FileCheck2 className="h-8 w-8 text-slate-300" />
          </div>
          <p className="mt-4 text-base font-bold text-slate-800">
            No {tab ? `${STATUS_MAP[tab]?.label.toLowerCase()} ` : ''}submissions
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {tab === 'pending' ? 'All caught up — no pending reviews' : 'Nothing here yet'}
          </p>
          {tab !== '' && (
            <button onClick={() => setTab('')} className="mt-4 text-sm font-semibold text-blue-600 hover:underline">
              View all submissions
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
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
        <div className="flex justify-center pt-2">
          <button
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
            className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-600 shadow-sm transition-all hover:bg-slate-50 hover:shadow disabled:opacity-50"
          >
            {isFetchingNextPage ? <><Spinner className="h-4 w-4" /> Loading…</> : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}
