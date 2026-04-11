import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from 'react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import api from '@/lib/api'
import type { ApiResponse, Property } from '@/types'
import { formatINR, formatDate, daysUntil } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import { X, ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react'

const enquirySchema = z.object({
  message: z.string().min(10, 'Please enter at least 10 characters').max(1000),
})
type EnquiryForm = z.infer<typeof enquirySchema>

const STATUS_BADGE: Record<string, 'green' | 'yellow' | 'red' | 'gray' | 'blue'> = {
  active: 'green', pending: 'yellow', draft: 'gray', archived: 'gray', expired: 'red',
}

// ── Image Lightbox ────────────────────────────────────────────────────────────

function ImageLightbox({
  images,
  initialIndex,
  onClose,
}: {
  images: string[]
  initialIndex: number
  onClose: () => void
}) {
  const [current, setCurrent] = useState(initialIndex)

  const prev = useCallback(() => setCurrent(i => (i - 1 + images.length) % images.length), [images.length])
  const next = useCallback(() => setCurrent(i => (i + 1) % images.length), [images.length])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose, prev, next])

  // Lock scroll
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95"
      onClick={onClose}
    >
      {/* Close */}
      <button
        className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors z-10"
        onClick={onClose}
      >
        <X className="h-6 w-6" />
      </button>

      {/* Counter */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/50 text-white text-sm font-medium px-3 py-1 rounded-full">
        {current + 1} / {images.length}
      </div>

      {/* Prev */}
      {images.length > 1 && (
        <button
          className="absolute left-3 sm:left-6 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 transition-colors z-10"
          onClick={e => { e.stopPropagation(); prev() }}
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}

      {/* Main image */}
      <div
        className="flex items-center justify-center w-full h-full px-16 sm:px-24"
        onClick={e => e.stopPropagation()}
      >
        <img
          key={current}
          src={images[current]}
          alt={`Image ${current + 1}`}
          className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl select-none"
          draggable={false}
        />
      </div>

      {/* Next */}
      {images.length > 1 && (
        <button
          className="absolute right-3 sm:right-6 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 transition-colors z-10"
          onClick={e => { e.stopPropagation(); next() }}
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      )}

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 overflow-x-auto max-w-[90vw] px-2 pb-1"
          onClick={e => e.stopPropagation()}
        >
          {images.map((img, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={`flex-shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 transition-all ${
                i === current ? 'border-white scale-110' : 'border-transparent opacity-60 hover:opacity-90'
              }`}
            >
              <img src={img} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { isAuthenticated } = useAuthStore()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [activeImage, setActiveImage] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [enquirySent, setEnquirySent] = useState(false)

  const { data: property, isLoading, error } = useQuery(
    ['property', id],
    async () => {
      const res = await api.get<ApiResponse<Property>>(`/properties/${id}`)
      return res.data.data
    },
    { enabled: !!id },
  )

  const { data: savedIds } = useQuery<string[]>(
    'saved-property-ids',
    async () => {
      const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
      return res.data.data.map((p) => p.property_id)
    },
    { enabled: isAuthenticated },
  )

  const isSaved = savedIds?.includes(id ?? '') ?? false

  const { mutate: toggleSave } = useMutation(
    async () => {
      if (isSaved) {
        await api.delete(`/users/me/saved-properties/${id}`)
      } else {
        await api.post('/users/me/saved-properties', { property_id: id })
      }
    },
    { onSuccess: () => qc.invalidateQueries('saved-property-ids') },
  )

  const { mutate: getDocumentUrls, isLoading: isLoadingDocs } = useMutation(
    async () => {
      const res = await api.get<ApiResponse<{ key: string; url: string; name: string }[]>>(
        `/properties/${id}/documents`,
      )
      return res.data.data
    },
    {
      onSuccess: (docs) => {
        if (docs.length > 0) window.open(docs[0].url, '_blank')
      },
    },
  )

  const enquiryForm = useForm<EnquiryForm>({ resolver: zodResolver(enquirySchema) })
  const { mutate: submitEnquiry, isLoading: isSubmitting } = useMutation(
    async (data: EnquiryForm) => {
      await api.post('/enquiries', { property_id: id, message: data.message })
    },
    {
      onSuccess: () => {
        setEnquirySent(true)
        enquiryForm.reset()
      },
    },
  )

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <Spinner className="h-8 w-8" />
      </div>
    )
  }

  if (error || !property) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-gray-900">Property not found</h1>
        <p className="mt-2 text-sm text-gray-500">The listing may have been removed or archived.</p>
        <Link to="/properties" className="mt-4 inline-block btn-primary">Browse properties</Link>
      </div>
    )
  }

  const daysLeft = daysUntil(property.auction_date)
  const isUrgent = daysLeft >= 0 && daysLeft <= 3
  const images = property.images ?? []

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Lightbox */}
      {lightboxOpen && images.length > 0 && (
        <ImageLightbox
          images={images}
          initialIndex={activeImage}
          onClose={() => setLightboxOpen(false)}
        />
      )}

      {/* Breadcrumb */}
      <nav className="text-sm text-gray-500 mb-4 flex items-center gap-1 flex-wrap">
        <Link to="/properties" className="hover:text-primary">Properties</Link>
        <span>/</span>
        <span className="text-gray-700">{property.city}</span>
        <span>/</span>
        <span className="text-gray-700 truncate max-w-xs">{property.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: images + details */}
        <div className="lg:col-span-2 space-y-6">

          {/* Image gallery */}
          <div className="card overflow-hidden">
            {/* Main image */}
            <div
              className="aspect-[16/9] bg-gray-100 relative overflow-hidden group cursor-pointer"
              onClick={() => images.length > 0 && setLightboxOpen(true)}
            >
              {images.length > 0 ? (
                <>
                  <img
                    src={images[activeImage]}
                    alt={property.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  {/* Expand hint */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/20">
                    <div className="flex items-center gap-2 bg-black/60 text-white text-sm font-medium px-4 py-2 rounded-full backdrop-blur-sm">
                      <ZoomIn className="h-4 w-4" />
                      <span>{images.length > 1 ? `View all ${images.length} photos` : 'View photo'}</span>
                    </div>
                  </div>
                  {/* Image counter badge */}
                  {images.length > 1 && (
                    <div className="absolute bottom-3 right-3 bg-black/60 text-white text-xs font-medium px-2.5 py-1 rounded-full backdrop-blur-sm">
                      {activeImage + 1}/{images.length}
                    </div>
                  )}
                  {/* Prev/Next arrows on image */}
                  {images.length > 1 && (
                    <>
                      <button
                        onClick={e => { e.stopPropagation(); setActiveImage(i => (i - 1 + images.length) % images.length) }}
                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/70"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); setActiveImage(i => (i + 1) % images.length) }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/70"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-center h-full">
                  <svg className="h-16 w-16 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                      d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                  </svg>
                </div>
              )}
            </div>

            {/* Thumbnail strip */}
            {images.length > 1 && (
              <div className="flex gap-2 p-3 overflow-x-auto scrollbar-thin">
                {images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveImage(i)}
                    className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-all hover:opacity-90 ${
                      i === activeImage ? 'border-primary ring-2 ring-primary/20' : 'border-transparent'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
                {images.length > 4 && (
                  <button
                    onClick={() => setLightboxOpen(true)}
                    className="flex-shrink-0 w-16 h-16 rounded-lg border-2 border-dashed border-gray-200 flex items-center justify-center text-xs text-gray-500 hover:border-primary hover:text-primary transition-colors"
                  >
                    +{images.length - 4}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Title + badges */}
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="text-2xl font-bold text-gray-900 flex-1">{property.title}</h1>
              <div className="flex items-center gap-2">
                <Badge variant={STATUS_BADGE[property.status] ?? 'gray'}>{property.status}</Badge>
                {isAuthenticated && (
                  <button
                    onClick={() => toggleSave()}
                    className="p-2 rounded-full border border-gray-200 hover:border-red-300 hover:text-red-500 transition-colors"
                    title={isSaved ? 'Remove from saved' : 'Save property'}
                  >
                    <svg
                      className={`h-5 w-5 ${isSaved ? 'fill-red-500 text-red-500' : 'text-gray-400'}`}
                      fill={isSaved ? 'currentColor' : 'none'}
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
            <p className="mt-1 text-gray-600">{property.address}, {property.city}, {property.state} — {property.pincode}</p>
          </div>

          {/* Key details grid */}
          <div className="card p-6">
            <h2 className="text-base font-semibold text-gray-900 mb-4">Property Details</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {[
                { label: 'Type',       value: property.property_type },
                property.sub_type && { label: 'Sub-Type', value: property.sub_type },
                property.area_sqft && { label: 'Area', value: `${property.area_sqft.toLocaleString()} sq ft` },
                property.floor != null && { label: 'Floor', value: String(property.floor) },
                property.possession_status && { label: 'Possession', value: property.possession_status },
                property.property_age_years != null && { label: 'Age', value: `${property.property_age_years} yrs` },
              ].filter((x): x is { label: string; value: string } => Boolean(x)).map(({ label, value }) => (
                <div key={label}>
                  <dt className="text-xs text-gray-400">{label}</dt>
                  <dd className="text-sm font-medium text-gray-900 mt-0.5 capitalize">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Description */}
          {property.description && (
            <div className="card p-6">
              <h2 className="text-base font-semibold text-gray-900 mb-3">Description</h2>
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">{property.description}</p>
            </div>
          )}

          {/* Documents */}
          {property.documents.length > 0 && (
            <div className="card p-6">
              <h2 className="text-base font-semibold text-gray-900 mb-3">Auction Documents</h2>
              {isAuthenticated ? (
                <div className="space-y-2">
                  {property.documents.map((doc) => (
                    <button
                      key={doc.key}
                      onClick={() => getDocumentUrls()}
                      disabled={isLoadingDocs}
                      className="flex items-center gap-3 w-full text-left px-4 py-3 rounded-lg border border-gray-200 hover:border-primary hover:bg-blue-50 transition-colors"
                    >
                      <svg className="h-5 w-5 text-red-500 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" />
                      </svg>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{doc.name}</p>
                        <p className="text-xs text-gray-400">{doc.doc_type}</p>
                      </div>
                      <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-600 bg-yellow-50 border border-yellow-100 rounded-lg p-4">
                  <Link to={`/auth/login?return=/properties/${id}`} className="text-primary font-medium hover:underline">
                    Sign in
                  </Link>{' '}
                  to view and download auction documents.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: auction info + enquiry */}
        <div className="space-y-5">
          {/* Auction card */}
          <div className="card p-6">
            <div className="mb-4">
              <p className="text-xs text-gray-400 uppercase tracking-wide">Reserve Price</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{formatINR(property.reserve_price)}</p>
            </div>

            {property.emd_amount && (
              <div className="mb-4">
                <p className="text-xs text-gray-400">EMD Amount</p>
                <p className="text-base font-semibold text-gray-700 mt-0.5">{formatINR(property.emd_amount)}</p>
              </div>
            )}

            <div className={`rounded-lg p-3 mb-4 ${isUrgent ? 'bg-red-50' : 'bg-blue-50'}`}>
              <p className="text-xs text-gray-400">Auction Date</p>
              <p className={`text-base font-bold mt-0.5 ${isUrgent ? 'text-red-700' : 'text-blue-800'}`}>
                {formatDate(property.auction_date)}
                {property.auction_time && ` at ${property.auction_time}`}
              </p>
              <p className={`text-xs mt-1 ${isUrgent ? 'text-red-600' : 'text-blue-600'}`}>
                {daysLeft < 0
                  ? 'Auction passed'
                  : daysLeft === 0
                  ? 'Today!'
                  : `${daysLeft} day${daysLeft !== 1 ? 's' : ''} remaining`}
              </p>
            </div>

            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Mode</dt>
                <dd className="font-medium capitalize">{property.auction_mode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Bank</dt>
                <dd className="font-medium text-right max-w-[60%]">{property.bank_name}</dd>
              </div>
              {property.branch_name && (
                <div className="flex justify-between">
                  <dt className="text-gray-500">Branch</dt>
                  <dd className="font-medium text-right max-w-[60%]">{property.branch_name}</dd>
                </div>
              )}
              {property.contact_person && (
                <div className="flex justify-between">
                  <dt className="text-gray-500">Contact</dt>
                  <dd className="font-medium">{property.contact_person}</dd>
                </div>
              )}
            </dl>

            {property.auction_platform_url && (
              <a
                href={property.auction_platform_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 btn-primary w-full block text-center"
              >
                Bid Online →
              </a>
            )}
          </div>

          {/* Enquiry form */}
          <div className="card p-6">
            <h2 className="text-base font-semibold text-gray-900 mb-4">Enquire About This Property</h2>

            {enquirySent ? (
              <div className="text-center py-4">
                <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center mx-auto">
                  <svg className="h-5 w-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <p className="mt-3 text-sm font-medium text-gray-900">Enquiry sent!</p>
                <p className="mt-1 text-xs text-gray-500">Our team will get back to you shortly.</p>
                <button onClick={() => setEnquirySent(false)} className="mt-3 text-xs text-primary hover:underline">
                  Send another
                </button>
              </div>
            ) : isAuthenticated ? (
              <form onSubmit={enquiryForm.handleSubmit((d) => submitEnquiry(d))} className="space-y-3">
                <div>
                  <label className="label">Your message</label>
                  <textarea
                    className="input min-h-[100px] resize-y"
                    placeholder="Ask about EMD process, auction procedure, property inspection…"
                    {...enquiryForm.register('message')}
                  />
                  {enquiryForm.formState.errors.message && (
                    <p className="mt-1 text-xs text-red-600">{enquiryForm.formState.errors.message.message}</p>
                  )}
                </div>
                <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
                  {isSubmitting ? <Spinner className="mx-auto" /> : 'Send Enquiry'}
                </button>
              </form>
            ) : (
              <div className="text-center py-2">
                <p className="text-sm text-gray-600 mb-3">Sign in to send an enquiry</p>
                <button
                  onClick={() => navigate(`/auth/login?return=/properties/${id}`)}
                  className="btn-primary w-full"
                >
                  Sign in
                </button>
                <p className="mt-2 text-xs text-gray-400">
                  No account?{' '}
                  <Link to="/auth/register" className="text-primary hover:underline">Register free</Link>
                </p>
              </div>
            )}
          </div>

          {/* Share */}
          <div className="card p-4 flex items-center justify-between">
            <span className="text-sm text-gray-600">Share this property</span>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Check out this property: ${property.title} — ${window.location.href}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-sm text-green-600 font-medium hover:text-green-700"
            >
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                <path d="M12 0C5.373 0 0 5.373 0 12c0 2.125.555 4.126 1.527 5.858L0 24l6.337-1.507A11.946 11.946 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.87 0-3.625-.484-5.145-1.332L2.5 21.5l.847-4.235A9.957 9.957 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
              </svg>
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
