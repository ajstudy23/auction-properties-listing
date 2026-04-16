/**
 * Admin property detail view — /admin/properties/:id
 * Full read-only view with image gallery, all fields, documents, status management.
 */
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyDocument, PropertyStatus } from '@/types'
import { formatINR, formatINRShort, formatDate, relativeAuctionDate } from '@/lib/utils'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import { useAuthStore } from '@/store/authStore'
import clsx from 'clsx'
import {
  ArrowLeft, Pencil, Trash2, ExternalLink, MapPin, Landmark,
  Calendar, Clock, Building2, FileText, Video, ImageIcon,
  ChevronLeft, ChevronRight, X, Download, Eye, Tag,
  Maximize2, Home, Phone, User as UserIcon, Hash, Ruler,
  Layers, CheckCircle2, AlertCircle, Info, Globe,
} from 'lucide-react'

// ── Constants ─────────────────────────────────────────────────────────────────

const STATUS_OPTIONS: PropertyStatus[] = ['draft', 'active', 'archived', 'expired']

const STATUS_STYLE: Record<string, string> = {
  active:   'border-green-200 bg-green-50 text-green-700',
  draft:    'border-slate-200 bg-slate-50 text-slate-600',
  archived: 'border-slate-200 bg-slate-50 text-slate-500',
  expired:  'border-red-200 bg-red-50 text-red-600',
  pending:  'border-amber-200 bg-amber-50 text-amber-700',
}

const STATUS_LABELS: Record<string, string> = {
  active: 'Active', draft: 'Draft', archived: 'Archived', expired: 'Expired', pending: 'Pending',
}

const TYPE_COLORS: Record<string, string> = {
  residential: 'bg-blue-50 text-blue-700 ring-blue-200',
  commercial:  'bg-purple-50 text-purple-700 ring-purple-200',
  industrial:  'bg-orange-50 text-orange-700 ring-orange-200',
  land:        'bg-green-50 text-green-700 ring-green-200',
  vehicle:     'bg-cyan-50 text-cyan-700 ring-cyan-200',
  other:       'bg-slate-50 text-slate-600 ring-slate-200',
}

const AUCTION_MODE_LABEL: Record<string, string> = {
  physical: 'Physical', online: 'Online', sarfaesi: 'SARFAESI',
}

// ── Image lightbox ────────────────────────────────────────────────────────────

function Lightbox({
  images,
  index,
  onClose,
}: {
  images: string[]
  index: number
  onClose: () => void
}) {
  const [current, setCurrent] = useState(index)

  const prev = () => setCurrent((c) => (c - 1 + images.length) % images.length)
  const next = () => setCurrent((c) => (c + 1) % images.length)

  // Keyboard navigation
  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') prev()
    if (e.key === 'ArrowRight') next()
    if (e.key === 'Escape') onClose()
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95"
      onKeyDown={handleKey}
      tabIndex={0}
      autoFocus
    >
      {/* Close */}
      <button
        onClick={onClose}
        className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Counter */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white/80">
        {current + 1} / {images.length}
      </div>

      {/* Prev */}
      {images.length > 1 && (
        <button
          onClick={prev}
          className="absolute left-3 sm:left-6 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}

      {/* Image */}
      <img
        src={images[current]}
        alt={`Photo ${current + 1}`}
        className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
      />

      {/* Next */}
      {images.length > 1 && (
        <button
          onClick={next}
          className="absolute right-3 sm:right-6 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      )}

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 overflow-x-auto px-4">
          {images.map((img, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={clsx(
                'h-12 w-12 flex-shrink-0 rounded-lg overflow-hidden ring-2 transition-all',
                i === current ? 'ring-white opacity-100' : 'ring-transparent opacity-50 hover:opacity-80',
              )}
            >
              <img src={img} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Delete modal ──────────────────────────────────────────────────────────────

function DeleteModal({
  title,
  onConfirm,
  onCancel,
  isDeleting,
}: {
  title: string
  onConfirm: () => void
  onCancel: () => void
  isDeleting: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <Trash2 className="h-6 w-6 text-red-600" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900">Delete Property</h3>
          <p className="mt-2 text-sm text-slate-500">
            Permanently delete <span className="font-medium text-slate-700">"{title}"</span>?
            This cannot be undone.
          </p>
        </div>
        <div className="flex gap-3 border-t border-slate-100 px-6 py-4">
          <button onClick={onCancel} className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
          >
            {isDeleting ? <><Spinner className="h-4 w-4" /> Deleting…</> : 'Delete permanently'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Info row ──────────────────────────────────────────────────────────────────

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value?: string | number | null }) {
  if (value == null || value === '') return null
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-slate-50 last:border-0">
      <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
        <Icon className="h-3.5 w-3.5 text-slate-500" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">{label}</p>
        <p className="mt-0.5 text-sm font-medium text-slate-800 break-words">{value}</p>
      </div>
    </div>
  )
}

function Section({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-3.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100">
          <Icon className="h-3.5 w-3.5 text-slate-600" />
        </div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </div>
  )
}

// ── Document item ─────────────────────────────────────────────────────────────

function DocItem({ doc, propertyId }: { doc: PropertyDocument; propertyId: string }) {
  const ext = doc.name.split('.').pop()?.toUpperCase() ?? 'FILE'
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 transition-colors hover:bg-slate-100">
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-red-100 text-[9px] font-bold text-red-700">
        {ext === 'PDF' ? 'PDF' : ext}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-800 line-clamp-1">{doc.name}</p>
        <p className="text-xs text-slate-400 capitalize">{doc.doc_type.replace(/_/g, ' ')}</p>
      </div>
      <a
        href={`/api/v1/properties/${propertyId}/documents/${doc.key}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
        title="Download"
      >
        <Download className="h-3.5 w-3.5" />
      </a>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function AdminPropertyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user } = useAuthStore()
  const isSuperAdmin = user?.role === 'SUPER_ADMIN'

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [showDelete, setShowDelete] = useState(false)
  const [statusSaving, setStatusSaving] = useState(false)

  const { data: property, isLoading, error } = useQuery(
    ['property', id],
    async () => {
      const res = await api.get<ApiResponse<Property>>(`/properties/${id}`)
      return res.data.data
    },
    { enabled: !!id },
  )

  const { mutate: changeStatus } = useMutation(
    async (status: PropertyStatus) => {
      setStatusSaving(true)
      await api.patch(`/properties/${id}/status`, { status })
    },
    {
      onSuccess: () => {
        qc.invalidateQueries(['property', id])
        qc.invalidateQueries('admin-properties')
        setStatusSaving(false)
      },
      onError: () => setStatusSaving(false),
    },
  )

  const { mutate: deleteProperty, isLoading: isDeleting } = useMutation(
    () => api.delete(`/properties/${id}`),
    {
      onSuccess: () => {
        qc.invalidateQueries('admin-properties')
        navigate('/admin/properties')
      },
    },
  )

  // ── Loading / error ───────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="h-8 w-8 text-blue-600" />
      </div>
    )
  }

  if (error || !property) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
        <AlertCircle className="h-10 w-10 text-red-400" />
        <div>
          <p className="font-semibold text-slate-900">Property not found</p>
          <p className="mt-1 text-sm text-slate-500">This property may have been deleted.</p>
        </div>
        <Link to="/admin/properties" className="btn-primary text-sm">
          Back to properties
        </Link>
      </div>
    )
  }

  const p = property
  const days = Math.ceil((new Date(p.auction_date).getTime() - Date.now()) / 86_400_000)
  const auctionLabel = days < 0
    ? `Auction was ${Math.abs(days)} days ago`
    : days === 0 ? 'Auction is today'
    : days === 1 ? 'Auction is tomorrow'
    : `Auction in ${days} days`

  return (
    <div className="space-y-5 pb-8">

      {/* ── Top bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/properties"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wide">Property Detail</p>
            <h1 className="text-base font-bold text-slate-900 line-clamp-1 sm:text-lg">{p.title}</h1>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Link
            to={`/properties/${p.property_id}`}
            target="_blank"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-50"
          >
            <Globe className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">View on site</span>
          </Link>
          <Link
            to={`/admin/properties/${p.property_id}/edit`}
            className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 shadow-sm transition-colors hover:bg-blue-100"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Link>
          {isSuperAdmin && (
            <button
              onClick={() => setShowDelete(true)}
              className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 shadow-sm transition-colors hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Two-column layout (stacked on mobile) ── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">

        {/* ── Left / main column ── */}
        <div className="space-y-5 xl:col-span-2">

          {/* Image gallery */}
          {p.images?.length > 0 ? (
            <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
              {/* Hero image */}
              <div
                className="relative cursor-zoom-in overflow-hidden bg-slate-100"
                style={{ paddingTop: '52%' }}
                onClick={() => setLightboxIndex(0)}
              >
                <img
                  src={p.images[0]}
                  alt={p.title}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                />
                <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg bg-black/50 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  <Maximize2 className="h-3 w-3" />
                  {p.images.length} photo{p.images.length !== 1 ? 's' : ''}
                </div>
              </div>

              {/* Thumbnail strip */}
              {p.images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto p-3">
                  {p.images.map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setLightboxIndex(i)}
                      className={clsx(
                        'h-16 w-20 flex-shrink-0 overflow-hidden rounded-xl ring-2 transition-all',
                        i === 0 ? 'ring-blue-500' : 'ring-transparent opacity-70 hover:opacity-100',
                      )}
                    >
                      <img src={img} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-48 items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white text-center">
              <div>
                <ImageIcon className="mx-auto h-10 w-10 text-slate-200" />
                <p className="mt-2 text-sm text-slate-400">No images uploaded</p>
              </div>
            </div>
          )}

          {/* Description */}
          {p.description && (
            <Section title="Description" icon={Info}>
              <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">{p.description}</p>
            </Section>
          )}

          {/* Auction details */}
          <Section title="Auction Details" icon={Calendar}>
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              <InfoRow icon={Calendar} label="Auction Date" value={formatDate(p.auction_date)} />
              {p.auction_time && <InfoRow icon={Clock} label="Auction Time" value={p.auction_time} />}
              <InfoRow icon={Tag} label="Auction Mode" value={AUCTION_MODE_LABEL[p.auction_mode] ?? p.auction_mode} />
              {p.auction_platform_url && (
                <div className="flex items-start gap-3 py-2.5 border-b border-slate-50">
                  <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
                    <Globe className="h-3.5 w-3.5 text-slate-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Platform URL</p>
                    <a
                      href={p.auction_platform_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline break-all"
                    >
                      {p.auction_platform_url}
                      <ExternalLink className="h-3 w-3 flex-shrink-0" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Countdown banner */}
            <div className={clsx(
              'mt-3 flex items-center gap-3 rounded-xl px-4 py-3',
              days < 0 ? 'bg-red-50' : days <= 3 ? 'bg-amber-50' : days <= 14 ? 'bg-blue-50' : 'bg-slate-50',
            )}>
              <Calendar className={clsx(
                'h-5 w-5 flex-shrink-0',
                days < 0 ? 'text-red-500' : days <= 3 ? 'text-amber-500' : days <= 14 ? 'text-blue-500' : 'text-slate-400',
              )} />
              <div>
                <p className={clsx(
                  'text-sm font-semibold',
                  days < 0 ? 'text-red-700' : days <= 3 ? 'text-amber-700' : days <= 14 ? 'text-blue-700' : 'text-slate-600',
                )}>
                  {auctionLabel}
                </p>
                <p className="text-xs text-slate-500">{formatDate(p.auction_date)}{p.auction_time ? ` at ${p.auction_time}` : ''}</p>
              </div>
            </div>
          </Section>

          {/* Location */}
          <Section title="Location" icon={MapPin}>
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              <InfoRow icon={Home}    label="Address"  value={p.address} />
              <InfoRow icon={MapPin}  label="City"     value={p.city} />
              <InfoRow icon={MapPin}  label="State"    value={p.state} />
              <InfoRow icon={Hash}    label="Pincode"  value={p.pincode} />
              {p.latitude  && <InfoRow icon={MapPin} label="Latitude"  value={p.latitude} />}
              {p.longitude && <InfoRow icon={MapPin} label="Longitude" value={p.longitude} />}
            </div>
          </Section>

          {/* Property specs */}
          <Section title="Property Specifications" icon={Building2}>
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              <InfoRow icon={Building2} label="Property Type" value={p.property_type} />
              {p.sub_type && <InfoRow icon={Tag}   label="Sub-Type"         value={p.sub_type.replace(/_/g, ' ')} />}
              {p.area_sqft && <InfoRow icon={Ruler}  label="Area"           value={`${p.area_sqft.toLocaleString()} sq ft`} />}
              {p.floor != null && <InfoRow icon={Layers} label="Floor"      value={p.floor} />}
              {p.property_age_years != null && <InfoRow icon={Clock} label="Property Age" value={`${p.property_age_years} years`} />}
              {p.possession_status && <InfoRow icon={CheckCircle2} label="Possession" value={p.possession_status} />}
              {p.drt_case_ref && <InfoRow icon={Hash} label="DRT / Case Ref" value={p.drt_case_ref} />}
            </div>
          </Section>

          {/* Bank / lender */}
          <Section title="Lender / Bank" icon={Landmark}>
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              <InfoRow icon={Landmark}  label="Bank Name"       value={p.bank_name} />
              {p.branch_name    && <InfoRow icon={Building2} label="Branch"       value={p.branch_name} />}
              {p.branch_address && <InfoRow icon={MapPin}    label="Branch Address" value={p.branch_address} />}
              {p.contact_person && <InfoRow icon={UserIcon}  label="Contact Person" value={p.contact_person} />}
              {p.contact_phone  && <InfoRow icon={Phone}     label="Contact Phone"  value={p.contact_phone} />}
            </div>
          </Section>

          {/* Videos */}
          {p.videos?.length > 0 && (
            <Section title={`Videos (${p.videos.length})`} icon={Video}>
              <div className="space-y-2">
                {p.videos.map((url, i) => (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50"
                  >
                    <Video className="h-4 w-4 flex-shrink-0 text-blue-500" />
                    <span className="line-clamp-1 flex-1 text-slate-700">Video {i + 1}</span>
                    <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
                  </a>
                ))}
              </div>
            </Section>
          )}

          {/* Documents */}
          {p.documents?.length > 0 && (
            <Section title={`Documents (${p.documents.length})`} icon={FileText}>
              <div className="space-y-2">
                {p.documents.map((doc) => (
                  <DocItem key={doc.key} doc={doc} propertyId={p.property_id} />
                ))}
              </div>
            </Section>
          )}
        </div>

        {/* ── Right / sidebar column ── */}
        <div className="space-y-5">

          {/* Status card */}
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Status & Pricing</h2>
            </div>
            <div className="p-5 space-y-4">

              {/* Status selector */}
              <div>
                <label className="label mb-1.5">Listing Status</label>
                <div className="relative">
                  <select
                    value={p.status}
                    onChange={(e) => changeStatus(e.target.value as PropertyStatus)}
                    disabled={statusSaving}
                    className={clsx(
                      'w-full appearance-none rounded-xl border py-2.5 pl-3.5 pr-9 text-sm font-semibold',
                      'focus:outline-none focus:ring-2 focus:ring-blue-400 transition-colors',
                      STATUS_STYLE[p.status],
                      statusSaving && 'opacity-60',
                    )}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                    {statusSaving
                      ? <Spinner className="h-3.5 w-3.5" />
                      : <ChevronRight className="h-3.5 w-3.5 rotate-90 opacity-60" />}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">
                  Changes take effect immediately
                </p>
              </div>

              {/* Price */}
              <div className="rounded-xl bg-slate-50 px-4 py-4 ring-1 ring-slate-100">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Reserve Price</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{formatINRShort(p.reserve_price)}</p>
                <p className="text-xs text-slate-500">{formatINR(p.reserve_price)}</p>
                {p.emd_amount != null && (
                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">EMD Amount</p>
                    <p className="mt-0.5 text-lg font-bold text-slate-800">{formatINRShort(p.emd_amount)}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Property type */}
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Classification</h2>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400 mb-1.5">Type</p>
                <span className={clsx(
                  'inline-flex items-center rounded-xl px-3 py-1.5 text-sm font-semibold ring-1 capitalize',
                  TYPE_COLORS[p.property_type] ?? TYPE_COLORS.other,
                )}>
                  {p.property_type}
                  {p.sub_type && ` · ${p.sub_type.replace(/_/g, ' ')}`}
                </span>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400 mb-1.5">Auction Mode</p>
                <span className="inline-flex items-center rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700">
                  {AUCTION_MODE_LABEL[p.auction_mode] ?? p.auction_mode}
                </span>
              </div>
              {p.possession_status && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400 mb-1.5">Possession</p>
                  <span className="inline-flex items-center rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700">
                    {p.possession_status}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Quick stats */}
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Activity</h2>
            </div>
            <div className="divide-y divide-slate-50 px-5">
              <div className="flex items-center justify-between py-3">
                <p className="text-xs text-slate-500">Total Views</p>
                <p className="text-sm font-bold text-slate-900">{(p.view_count ?? 0).toLocaleString()}</p>
              </div>
              <div className="flex items-center justify-between py-3">
                <p className="text-xs text-slate-500">Images</p>
                <p className="text-sm font-bold text-slate-900">{p.images?.length ?? 0}</p>
              </div>
              <div className="flex items-center justify-between py-3">
                <p className="text-xs text-slate-500">Documents</p>
                <p className="text-sm font-bold text-slate-900">{p.documents?.length ?? 0}</p>
              </div>
              <div className="flex items-center justify-between py-3">
                <p className="text-xs text-slate-500">Videos</p>
                <p className="text-sm font-bold text-slate-900">{p.videos?.length ?? 0}</p>
              </div>
              <div className="flex items-center justify-between py-3">
                <p className="text-xs text-slate-500">Listed</p>
                <p className="text-xs font-medium text-slate-700">{formatDate(p.created_at)}</p>
              </div>
              <div className="flex items-center justify-between py-3">
                <p className="text-xs text-slate-500">Updated</p>
                <p className="text-xs font-medium text-slate-700">{formatDate(p.updated_at)}</p>
              </div>
              <div className="flex items-center justify-between py-3">
                <p className="text-xs text-slate-500">Property ID</p>
                <p className="text-[10px] font-mono text-slate-400 break-all text-right">{p.property_id}</p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Actions</h2>
            </div>
            <div className="space-y-2 p-4">
              <Link
                to={`/admin/properties/${p.property_id}/edit`}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Pencil className="h-4 w-4" />
                Edit Property
              </Link>
              <Link
                to={`/properties/${p.property_id}`}
                target="_blank"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Eye className="h-4 w-4" />
                View Public Listing
              </Link>
              {isSuperAdmin && (
                <button
                  onClick={() => setShowDelete(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-100"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Property
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox */}
      {lightboxIndex !== null && (
        <Lightbox
          images={p.images}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}

      {/* Delete modal */}
      {showDelete && (
        <DeleteModal
          title={p.title}
          onConfirm={() => deleteProperty()}
          onCancel={() => setShowDelete(false)}
          isDeleting={isDeleting}
        />
      )}
    </div>
  )
}
