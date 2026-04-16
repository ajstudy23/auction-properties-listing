import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from 'react-query'
import clsx from 'clsx'
import type { Property } from '@/types'
import { formatINRShort, daysUntil } from '@/lib/utils'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

interface PropertyCardProps {
  property: Property
  isSaved?: boolean
}

const TYPE_LABEL: Record<string, string> = {
  residential: 'Residential',
  commercial:  'Commercial',
  industrial:  'Industrial',
  land:        'Land / Plot',
  vehicle:     'Vehicle',
  other:       'Other',
}

const TYPE_COLOR: Record<string, string> = {
  residential: 'bg-blue-50 text-blue-600',
  commercial:  'bg-violet-50 text-violet-600',
  industrial:  'bg-orange-50 text-orange-600',
  land:        'bg-emerald-50 text-emerald-600',
  vehicle:     'bg-amber-50 text-amber-600',
  other:       'bg-ink-100 text-ink-500',
}

function AuctionCountdown({ days }: { days: number }) {
  if (days < 0) {
    return <span className="text-xs text-ink-400">Auction passed</span>
  }
  if (days === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-red-500 px-2 py-0.5 rounded-full animate-pulse">
        <span className="h-1.5 w-1.5 rounded-full bg-white" />
        Today!
      </span>
    )
  }
  if (days === 1) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-100 px-2 py-0.5 rounded-full">
        Tomorrow
      </span>
    )
  }
  if (days <= 7) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-700 bg-gold-50 border border-gold-200 px-2 py-0.5 rounded-full">
        {days} days left
      </span>
    )
  }
  return <span className="text-[11px] font-medium text-ink-500">{days} days left</span>
}

export default function PropertyCard({ property, isSaved = false }: PropertyCardProps) {
  const { isAuthenticated } = useAuthStore()
  const qc = useQueryClient()

  const { mutate: toggleSave, isLoading: isSaving } = useMutation(
    async () => {
      if (isSaved) {
        await api.delete(`/users/me/saved-properties/${property.property_id}`)
      } else {
        await api.post('/users/me/saved-properties', { property_id: property.property_id })
      }
    },
    {
      onSuccess: () => qc.invalidateQueries('saved-properties'),
    },
  )

  const daysLeft  = daysUntil(property.auction_date)
  const detailUrl = `/properties/${property.property_id}`
  const urgent    = daysLeft >= 0 && daysLeft <= 7

  return (
    <div className={clsx(
      'bg-white rounded-xl border overflow-hidden group transition-all duration-200',
      'hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] hover:-translate-y-0.5',
      urgent ? 'border-primary-100' : 'border-ink-100',
    )}>

      {/* ── Image ── */}
      <Link to={detailUrl} className="block relative aspect-[16/10] bg-ink-100 overflow-hidden">
        {property.images.length > 0 ? (
          <img
            src={property.images[0]}
            alt={property.title}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
            loading="lazy"
          />
        ) : (
          <div className="flex flex-col items-center justify-center w-full h-full gap-2 bg-gradient-to-br from-ink-50 to-ink-100">
            <svg className="h-10 w-10 text-ink-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
              <polyline strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} points="9 22 9 12 15 12 15 22" />
            </svg>
            <span className="text-xs text-ink-300">No image</span>
          </div>
        )}

        {/* Overlay badges — top left */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
          {property.auction_mode === 'online' && (
            <span className="bg-ink-900/80 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-0.5 rounded-md">
              Online
            </span>
          )}
          {property.auction_mode === 'sarfaesi' && (
            <span className="bg-violet-600/90 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-0.5 rounded-md">
              SARFAESI
            </span>
          )}
        </div>

        {/* Save button */}
        {isAuthenticated && (
          <button
            onClick={e => { e.preventDefault(); toggleSave() }}
            disabled={isSaving}
            className={clsx(
              'absolute top-2.5 right-2.5 p-1.5 rounded-full transition-all duration-150',
              isSaved
                ? 'bg-primary text-white shadow-sm'
                : 'bg-white/90 backdrop-blur-sm text-ink-400 hover:text-primary hover:bg-white shadow-sm',
            )}
            title={isSaved ? 'Remove from saved' : 'Save property'}
          >
            <svg
              className="h-4 w-4"
              fill={isSaved ? 'currentColor' : 'none'}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={isSaved ? 0 : 2}
            >
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>
        )}

        {/* Urgent ribbon */}
        {urgent && daysLeft >= 0 && daysLeft <= 3 && (
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-ink-900/60 to-transparent px-3 pb-2 pt-6">
            <AuctionCountdown days={daysLeft} />
          </div>
        )}
      </Link>

      {/* ── Body ── */}
      <div className="p-4">
        {/* Type + area */}
        <div className="flex items-center gap-2 mb-2.5">
          <span className={clsx(
            'text-[10px] font-semibold px-2 py-0.5 rounded-md',
            TYPE_COLOR[property.property_type] ?? 'bg-ink-100 text-ink-500',
          )}>
            {TYPE_LABEL[property.property_type] ?? property.property_type}
          </span>
          {property.area_sqft && (
            <span className="text-[10px] text-ink-400 font-medium">
              {property.area_sqft.toLocaleString('en-IN')} sq ft
            </span>
          )}
        </div>

        {/* Title */}
        <Link to={detailUrl}>
          <h3 className="text-sm font-semibold text-ink-900 leading-snug line-clamp-2 hover:text-primary transition-colors duration-150">
            {property.title}
          </h3>
        </Link>

        {/* Location */}
        <p className="mt-1.5 text-xs text-ink-400 flex items-center gap-1">
          <svg className="h-3 w-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span className="truncate">{[property.city, property.state].filter(Boolean).join(', ')}</span>
        </p>

        {/* Price + auction */}
        <div className="mt-3.5 pt-3.5 border-t border-ink-100">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[10px] text-ink-400 uppercase tracking-wider font-medium mb-0.5">Reserve Price</p>
              <p className="text-base font-bold text-ink-900">{formatINRShort(property.reserve_price)}</p>
            </div>
            {!(urgent && daysLeft <= 3) && (
              <div className="text-right">
                <p className="text-[10px] text-ink-400 uppercase tracking-wider font-medium mb-1">Auction</p>
                <AuctionCountdown days={daysLeft} />
              </div>
            )}
          </div>
        </div>

        {/* Bank */}
        <p className="mt-2.5 text-[10px] text-ink-300 truncate flex items-center gap-1.5">
          <svg className="h-3 w-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" />
          </svg>
          {property.bank_name}
        </p>
      </div>
    </div>
  )
}
