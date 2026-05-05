import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from 'react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyDocument } from '@/types'
import { formatINR, formatDate, daysUntil } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import Spinner from '@/components/ui/Spinner'
import { X, ChevronLeft, ChevronRight, ZoomIn, Play } from 'lucide-react'
import clsx from 'clsx'

const enquirySchema = z.object({
  message: z.string().min(10, 'Please enter at least 10 characters').max(1000),
})
type EnquiryForm = z.infer<typeof enquirySchema>

const TYPE_LABEL: Record<string, string> = {
  residential: 'Residential', commercial: 'Commercial', industrial: 'Industrial',
  land: 'Land / Plot', vehicle: 'Vehicle', other: 'Other',
}
const TYPE_COLOR: Record<string, string> = {
  residential: 'bg-blue-50 text-blue-600', commercial: 'bg-violet-50 text-violet-600',
  industrial: 'bg-orange-50 text-orange-600', land: 'bg-emerald-50 text-emerald-600',
  vehicle: 'bg-amber-50 text-amber-600', other: 'bg-ink-100 text-ink-500',
}

type MediaItem = { type: 'image' | 'video'; url: string }

// ── Lightbox ──────────────────────────────────────────────────────────────────
function MediaLightbox({ media, initialIndex, onClose }: {
  media: MediaItem[]; initialIndex: number; onClose: () => void
}) {
  const [current, setCurrent] = useState(initialIndex)
  const prev = useCallback(() => setCurrent(i => (i - 1 + media.length) % media.length), [media.length])
  const next = useCallback(() => setCurrent(i => (i + 1) % media.length), [media.length])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      // Don't hijack arrow keys while the user is interacting with a focused video player
      const tag = (document.activeElement as HTMLElement | null)?.tagName
      if (tag === 'VIDEO' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, prev, next])

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  const item = media[current]

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95" onClick={onClose}>
      <button className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors z-10" onClick={onClose}>
        <X className="h-6 w-6" />
      </button>
      <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/50 text-white text-sm font-medium px-3 py-1 rounded-full">
        {current + 1} / {media.length}
      </div>
      {media.length > 1 && (
        <button className="absolute left-3 sm:left-6 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 transition-colors z-10"
          onClick={e => { e.stopPropagation(); prev() }}>
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}
      <div className="flex items-center justify-center w-full h-full px-16 sm:px-24" onClick={e => e.stopPropagation()}>
        {item?.type === 'image' ? (
          <img key={current} src={item.url} alt={`Photo ${current + 1}`}
            className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl select-none" draggable={false} />
        ) : item?.type === 'video' ? (
          <video key={item.url} src={item.url} controls autoPlay
            className="max-w-full max-h-[85vh] rounded-lg shadow-2xl bg-black" />
        ) : null}
      </div>
      {media.length > 1 && (
        <button className="absolute right-3 sm:right-6 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 transition-colors z-10"
          onClick={e => { e.stopPropagation(); next() }}>
          <ChevronRight className="h-6 w-6" />
        </button>
      )}
      {media.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 overflow-x-auto max-w-[90vw] px-2"
          onClick={e => e.stopPropagation()}>
          {media.map((m, i) => (
            <button key={i} onClick={() => setCurrent(i)}
              className={clsx(
                'relative flex-shrink-0 w-12 h-12 rounded-lg overflow-hidden border-2 transition-all',
                i === current ? 'border-white' : 'border-transparent opacity-50 hover:opacity-80',
              )}>
              {m.type === 'image' ? (
                <img src={m.url} alt="" className="w-full h-full object-cover" />
              ) : (
                <>
                  <video src={m.url} preload="metadata" muted playsInline className="w-full h-full object-cover bg-black" />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                    <Play className="h-3.5 w-3.5 text-white drop-shadow" fill="white" />
                  </div>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Investment Snapshot tile ───────────────────────────────────────────────────
function SnapshotTile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={clsx('rounded-lg p-3', accent ? 'bg-gold-50 border border-gold-200' : 'bg-ink-50')}>
      <p className="text-[11px] uppercase tracking-wide text-ink-400 font-semibold">{label}</p>
      <p className={clsx('text-sm sm:text-base font-bold mt-0.5', accent ? 'text-gold-700' : 'text-ink-900')}>{value}</p>
    </div>
  )
}

// ── Countdown chip ─────────────────────────────────────────────────────────────
function CountdownChip({ days }: { days: number }) {
  if (days < 0) return <span className="text-sm text-ink-400">Auction passed</span>
  if (days === 0) return (
    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white bg-red-500 px-3 py-1 rounded-full animate-pulse">
      <span className="w-2 h-2 rounded-full bg-white" /> Today!
    </span>
  )
  if (days <= 3) return (
    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-full">
      {days} day{days !== 1 ? 's' : ''} left
    </span>
  )
  if (days <= 14) return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold-700 bg-gold-50 border border-gold-200 px-3 py-1 rounded-full">
      {days} days left
    </span>
  )
  return <span className="text-sm font-medium text-ink-600">{days} days left</span>
}

// ── Detail row ─────────────────────────────────────────────────────────────────
function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 border-b border-ink-50 last:border-0">
      <dt className="text-sm text-ink-400 flex-shrink-0 w-32">{label}</dt>
      <dd className="text-sm font-medium text-ink-900 text-right capitalize">{value}</dd>
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { isAuthenticated } = useAuthStore()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [activeIndex, setActiveIndex] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [enquirySent, setEnquirySent] = useState(false)

  const { data: property, isLoading, error } = useQuery(
    ['property', id],
    async () => (await api.get<ApiResponse<Property>>(`/properties/${id}`)).data.data,
    { enabled: !!id },
  )

  const { data: savedIds } = useQuery<string[]>(
    'saved-property-ids',
    async () => (await api.get<ApiResponse<Property[]>>('/users/me/saved-properties'))
      .data.data.map((p) => p.property_id),
    { enabled: isAuthenticated },
  )
  const isSaved = savedIds?.includes(id ?? '') ?? false

  const { mutate: toggleSave } = useMutation(
    async () => {
      if (isSaved) await api.delete(`/users/me/saved-properties/${id}`)
      else await api.post('/users/me/saved-properties', { property_id: id })
    },
    { onSuccess: () => qc.invalidateQueries('saved-property-ids') },
  )

  // Pre-fetch signed download URLs for all documents on mount (auth gated).
  // staleTime is < the 1h URL expiry so React Query refetches before they go stale.
  type SignedDoc = PropertyDocument & { download_url: string; expires_in: number }
  const { data: signedDocs, isLoading: isLoadingDocs } = useQuery(
    ['property-docs', id],
    async () => (await api.get<ApiResponse<SignedDoc[]>>(`/properties/${id}/documents`)).data.data,
    { enabled: !!id && isAuthenticated, staleTime: 50 * 60 * 1000 },
  )

  const enquiryForm = useForm<EnquiryForm>({ resolver: zodResolver(enquirySchema) })
  const { mutate: submitEnquiry, isLoading: isSubmitting } = useMutation(
    async (data: EnquiryForm) => { await api.post('/enquiries', { property_id: id, message: data.message }) },
    { onSuccess: () => { setEnquirySent(true); enquiryForm.reset() } },
  )

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Spinner className="h-8 w-8 text-primary" />
        <p className="text-sm text-ink-400">Loading property…</p>
      </div>
    )
  }

  if (error || !property) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <div className="text-5xl mb-4">🏚️</div>
        <h1 className="text-xl font-bold text-ink-900">Property not found</h1>
        <p className="mt-2 text-sm text-ink-500">This listing may have been removed or archived.</p>
        <Link to="/properties" className="mt-6 inline-block btn-primary">Browse properties</Link>
      </div>
    )
  }

  const daysLeft = daysUntil(property.auction_date)
  const isUrgent = daysLeft >= 0 && daysLeft <= 3
  const images   = property.images ?? []
  const videos   = property.videos ?? []
  const media: MediaItem[] = [
    ...images.map(url => ({ type: 'image' as const, url })),
    ...videos.map(url => ({ type: 'video' as const, url })),
  ]
  const current = media[activeIndex]

  return (
    <div className="min-h-screen bg-white">
      {lightboxOpen && media.length > 0 && (
        <MediaLightbox media={media} initialIndex={activeIndex} onClose={() => setLightboxOpen(false)} />
      )}

      {/* ── Breadcrumb ── */}
      <div className="bg-primary-50 border-b border-primary/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-2 text-xs text-ink-400 flex-wrap">
          <Link to="/properties" className="hover:text-primary transition-colors font-medium">Properties</Link>
          <span className="text-ink-200">/</span>
          <span className="text-ink-500">{property.city}</span>
          <span className="text-ink-200">/</span>
          <span className="text-ink-700 font-medium truncate max-w-xs">{property.title}</span>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 lg:gap-8 items-start">

          {/* ── LEFT column ── */}
          <div className="space-y-5 min-w-0">

            {/* Media gallery */}
            <div className="rounded-xl overflow-hidden border border-ink-100">
              {/* Main media */}
              <div
                className={clsx(
                  'relative overflow-hidden',
                  media.length > 0 ? 'aspect-[16/9]' : 'aspect-[16/9] bg-ink-50',
                  current?.type === 'image' && 'group cursor-pointer',
                )}
                onClick={() => current?.type === 'image' && setLightboxOpen(true)}
              >
                {current?.type === 'image' ? (
                  <>
                    <img
                      src={current.url}
                      alt={property.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                    />
                    {/* Hover overlay */}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                      <div className="flex items-center gap-2 bg-black/60 text-white text-sm font-medium px-4 py-2 rounded-full backdrop-blur-sm">
                        <ZoomIn className="h-4 w-4" />
                        {images.length > 1 ? `View all ${images.length} photos` : 'View photo'}
                      </div>
                    </div>
                  </>
                ) : current?.type === 'video' ? (
                  <video
                    key={current.url}
                    src={current.url}
                    controls
                    preload="metadata"
                    className="w-full h-full object-contain bg-ink-900"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center h-full gap-3 text-ink-300">
                    <svg className="h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                        d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                    </svg>
                    <span className="text-sm">No media available</span>
                  </div>
                )}
                {/* Counter */}
                {media.length > 1 && current && (
                  <div className="absolute bottom-3 right-3 bg-black/60 text-white text-xs font-medium px-2.5 py-1 rounded-full backdrop-blur-sm pointer-events-none">
                    {activeIndex + 1} / {media.length}
                  </div>
                )}
                {/* Nav arrows — always visible (no hover-only, so they work on touch) */}
                {media.length > 1 && current && (
                  <>
                    <button
                      onClick={e => { e.stopPropagation(); setActiveIndex(i => (i - 1 + media.length) % media.length) }}
                      className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/40 hover:bg-black/60 p-2 text-white transition-colors z-10"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); setActiveIndex(i => (i + 1) % media.length) }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/40 hover:bg-black/60 p-2 text-white transition-colors z-10"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnail strip */}
              {media.length > 1 && (
                <div className="flex gap-2 p-3 bg-ink-50 overflow-x-auto">
                  {media.slice(0, 8).map((item, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveIndex(i)}
                      className={clsx(
                        'relative flex-shrink-0 w-[60px] h-[60px] sm:w-[72px] sm:h-[72px] rounded-lg overflow-hidden border-2 transition-all',
                        i === activeIndex ? 'border-primary ring-2 ring-primary/20' : 'border-transparent opacity-60 hover:opacity-100',
                      )}
                    >
                      {item.type === 'image' ? (
                        <img src={item.url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <>
                          <video
                            src={item.url}
                            preload="metadata"
                            muted
                            playsInline
                            className="w-full h-full object-cover bg-ink-900"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <Play className="h-5 w-5 text-white drop-shadow" fill="white" />
                          </div>
                        </>
                      )}
                    </button>
                  ))}
                  {media.length > 8 && (
                    <button
                      onClick={() => setLightboxOpen(true)}
                      className="flex-shrink-0 w-[60px] h-[60px] sm:w-[72px] sm:h-[72px] rounded-lg border-2 border-dashed border-ink-200 flex items-center justify-center text-xs text-ink-400 hover:border-primary hover:text-primary transition-colors"
                    >
                      +{media.length - 8}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Title + actions */}
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded-md', TYPE_COLOR[property.property_type] ?? 'bg-ink-100 text-ink-500')}>
                    {TYPE_LABEL[property.property_type] ?? property.property_type}
                  </span>
                  <span className={clsx(
                    'text-xs font-semibold px-2 py-0.5 rounded-md capitalize',
                    property.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-ink-100 text-ink-500',
                  )}>
                    {property.status}
                  </span>
                  {property.area_sqft && (
                    <span className="text-xs text-ink-400 font-medium">{property.area_sqft.toLocaleString('en-IN')} sq ft</span>
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-ink-900 leading-tight tracking-tight">
                  {property.title}
                </h1>
                <p className="mt-1.5 text-sm text-ink-500 flex items-center gap-1.5">
                  <svg className="h-4 w-4 flex-shrink-0 text-ink-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                      d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  {[property.address, property.city, property.state, property.pincode].filter(Boolean).join(', ')}
                </p>
              </div>
              {isAuthenticated && (
                <button
                  onClick={() => toggleSave()}
                  className={clsx(
                    'flex-shrink-0 p-2.5 rounded-xl border transition-all',
                    isSaved
                      ? 'bg-primary border-primary text-white'
                      : 'border-ink-200 text-ink-400 hover:border-primary hover:text-primary',
                  )}
                  title={isSaved ? 'Remove from saved' : 'Save property'}
                >
                  <svg className="h-5 w-5" fill={isSaved ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </button>
              )}
            </div>

            {/* Investment Snapshot */}
            <div className="rounded-xl border border-ink-100 bg-white p-4 sm:p-5">
              <h2 className="text-xs font-semibold text-ink-400 uppercase tracking-wider mb-3">Investment Snapshot</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <SnapshotTile label="Reserve Price" value={formatINR(property.reserve_price)} />
                {property.market_price != null && (
                  <SnapshotTile label="Market Price" value={formatINR(property.market_price)} />
                )}
                {property.expected_monthly_rent != null && (
                  <SnapshotTile label="Expected Rent" value={`${formatINR(property.expected_monthly_rent)}/mo`} />
                )}
                {(() => {
                  const mp = property.market_price
                  const rent = property.expected_monthly_rent
                  if (!mp || !rent || mp <= 0) return null
                  const yieldPct = (rent * 12 / mp) * 100
                  return <SnapshotTile label="Approx Yield" value={`${yieldPct.toFixed(2)}% p.a.`} accent />
                })()}
                <SnapshotTile label="Auction Date" value={formatDate(property.auction_date)} />
              </div>
            </div>

            {/* Property details */}
            <div className="rounded-xl border border-ink-100 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-ink-100 bg-ink-50">
                <h2 className="text-sm font-semibold text-ink-900">Property Details</h2>
              </div>
              <div className="px-5 py-1">
                {[
                  { label: 'Property Type', value: TYPE_LABEL[property.property_type] ?? property.property_type },
                  property.sub_type && { label: 'Sub-Type', value: property.sub_type },
                  property.area_sqft && { label: 'Area', value: `${property.area_sqft.toLocaleString('en-IN')} sq ft` },
                  property.floor != null && { label: 'Floor', value: String(property.floor) },
                  property.possession_status && { label: 'Possession', value: property.possession_status },
                  property.property_age_years != null && { label: 'Age', value: `${property.property_age_years} years` },
                  { label: 'Bank', value: property.bank_name },
                  property.branch_name && { label: 'Branch', value: property.branch_name },
                ].filter((x): x is { label: string; value: string } => Boolean(x)).map(({ label, value }) => (
                  <DetailRow key={label} label={label} value={value} />
                ))}
              </div>
            </div>

            {/* Description */}
            {property.description && (
              <div className="rounded-xl border border-ink-100 bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-ink-100 bg-ink-50">
                  <h2 className="text-sm font-semibold text-ink-900">Description</h2>
                </div>
                <div className="px-5 py-4">
                  <p className="text-sm text-ink-700 leading-relaxed whitespace-pre-line">{property.description}</p>
                </div>
              </div>
            )}

            {/* Documents */}
            {property.documents.length > 0 && (
              <div className="rounded-xl border border-ink-100 bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-ink-100 bg-ink-50">
                  <h2 className="text-sm font-semibold text-ink-900">Auction Documents</h2>
                </div>
                <div className="p-4 space-y-2">
                  {isAuthenticated ? (
                    isLoadingDocs ? (
                      <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-ink-400">
                        <Spinner className="h-4 w-4" /> Preparing downloads…
                      </div>
                    ) : (
                      (signedDocs ?? []).map((doc) => (
                        <a
                          key={doc.key}
                          href={doc.download_url}
                          download={doc.name}
                          rel="noopener"
                          className="flex items-center gap-3 w-full text-left px-4 py-3 rounded-lg border border-ink-100 hover:border-primary hover:bg-primary-50 transition-all group"
                        >
                          <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center flex-shrink-0">
                            <svg className="h-4 w-4 text-primary" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" />
                            </svg>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-ink-900 truncate group-hover:text-primary transition-colors">{doc.name}</p>
                            <p className="text-xs text-ink-400 capitalize">{doc.doc_type}</p>
                          </div>
                          <svg className="h-4 w-4 text-ink-300 group-hover:text-primary transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                          </svg>
                        </a>
                      ))
                    )
                  ) : (
                    <div className="bg-gold-50 border border-gold-200 rounded-lg px-4 py-3 text-sm text-ink-700">
                      <Link to={`/auth/login?return=/properties/${id}`} className="text-primary font-semibold hover:underline">
                        Sign in
                      </Link>{' '}to view and download auction documents.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ── RIGHT column — sticky sidebar ── */}
          <div className="space-y-4 lg:sticky lg:top-[82px]">

            {/* Auction card */}
            <div className={clsx(
              'rounded-xl border overflow-hidden',
              isUrgent ? 'border-red-200' : 'border-ink-100',
            )}>
              {/* Price header */}
              <div className="px-5 py-5 bg-primary-50">
                <p className="text-xs font-semibold text-ink-400 uppercase tracking-widest mb-1">Reserve Price</p>
                <p className="text-3xl sm:text-4xl font-bold text-ink-900 tracking-tight">{formatINR(property.reserve_price)}</p>
                {property.emd_amount && (
                  <p className="text-xs text-ink-500 mt-1">EMD: <span className="font-semibold text-ink-700">{formatINR(property.emd_amount)}</span></p>
                )}
              </div>

              {/* Auction info */}
              <div className="px-5 py-4 bg-white border-t border-ink-100 space-y-4">
                {/* Date + countdown */}
                <div>
                  <p className="text-xs font-semibold text-ink-400 uppercase tracking-widest mb-1.5">Auction Date</p>
                  <p className="text-base font-bold text-ink-900">
                    {formatDate(property.auction_date)}
                    {property.auction_time && <span className="text-ink-500 font-normal text-sm"> at {property.auction_time}</span>}
                  </p>
                  <div className="mt-1.5">
                    <CountdownChip days={daysLeft} />
                  </div>
                </div>

                {/* Key info rows */}
                <div className="space-y-0 divide-y divide-ink-50">
                  <div className="flex justify-between py-2">
                    <span className="text-sm text-ink-400">Mode</span>
                    <span className="text-sm font-medium text-ink-900 capitalize">{property.auction_mode}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-sm text-ink-400">Bank</span>
                    <span className="text-sm font-medium text-ink-900 text-right max-w-[55%]">{property.bank_name}</span>
                  </div>
                  {property.contact_person && (
                    <div className="flex justify-between py-2">
                      <span className="text-sm text-ink-400">Contact</span>
                      <span className="text-sm font-medium text-ink-900">{property.contact_person}</span>
                    </div>
                  )}
                </div>

                {/* Bid online CTA */}
                {property.auction_platform_url && (
                  <a
                    href={property.auction_platform_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary w-full py-3 text-sm flex items-center justify-center gap-2"
                  >
                    Bid Online
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                    </svg>
                  </a>
                )}
              </div>
            </div>

            {/* Enquiry card */}
            <div className="rounded-xl border border-ink-100 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-ink-100 bg-ink-50">
                <h2 className="text-sm font-semibold text-ink-900">Enquire About This Property</h2>
              </div>
              <div className="p-5">
                {enquirySent ? (
                  <div className="text-center py-3">
                    <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-3">
                      <svg className="h-6 w-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <p className="text-sm font-semibold text-ink-900">Enquiry sent!</p>
                    <p className="mt-1 text-xs text-ink-400">Our team will get back to you shortly.</p>
                    <button onClick={() => setEnquirySent(false)} className="mt-3 text-xs text-primary hover:underline">
                      Send another
                    </button>
                  </div>
                ) : isAuthenticated ? (
                  <form onSubmit={enquiryForm.handleSubmit((d) => submitEnquiry(d))} className="space-y-3">
                    <div>
                      <label className="label text-xs">Your message</label>
                      <textarea
                        className="input min-h-[100px] resize-y text-sm"
                        placeholder="Ask about EMD process, auction procedure, property inspection…"
                        {...enquiryForm.register('message')}
                      />
                      {enquiryForm.formState.errors.message && (
                        <p className="mt-1 text-xs text-red-600">{enquiryForm.formState.errors.message.message}</p>
                      )}
                    </div>
                    <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-3">
                      {isSubmitting ? <Spinner className="mx-auto h-4 w-4" /> : 'Send Enquiry'}
                    </button>
                  </form>
                ) : (
                  <div className="text-center py-2">
                    <p className="text-sm text-ink-500 mb-4">Sign in to send an enquiry about this property.</p>
                    <button
                      onClick={() => navigate(`/auth/login?return=/properties/${id}`)}
                      className="btn-primary w-full py-3"
                    >
                      Sign in to enquire
                    </button>
                    <p className="mt-3 text-xs text-ink-400">
                      No account?{' '}
                      <Link to="/auth/register" className="text-primary hover:underline font-medium">Register free</Link>
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Share */}
            <div className="rounded-xl border border-ink-100 bg-white px-5 py-4 flex items-center justify-between">
              <span className="text-sm text-ink-500">Share this property</span>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out this bank auction property: ${property.title} — ${window.location.href}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm font-semibold text-[#25D366] hover:opacity-80 transition-opacity"
              >
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                  <path d="M12 0C5.373 0 0 5.373 0 12c0 2.125.555 4.126 1.527 5.858L0 24l6.337-1.507A11.946 11.946 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.87 0-3.625-.484-5.145-1.332L2.5 21.5l.847-4.235A9.957 9.957 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
                </svg>
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
