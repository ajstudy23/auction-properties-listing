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
  residential: 'bg-blue-100 text-blue-700',
  commercial:  'bg-purple-100 text-purple-700',
  industrial:  'bg-orange-100 text-orange-700',
  land:        'bg-green-100 text-green-700',
  vehicle:     'bg-yellow-100 text-yellow-700',
  other:       'bg-gray-100 text-gray-600',
}

function AuctionCountdown({ days }: { days: number }) {
  if (days < 0) {
    return (
      <span className="text-xs text-gray-400 font-medium">Auction passed</span>
    )
  }
  if (days === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-white bg-red-500 px-2 py-0.5 rounded-full animate-pulse">
        <span className="h-1.5 w-1.5 rounded-full bg-white" />
        Today!
      </span>
    )
  }
  if (days === 1) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
        Tomorrow
      </span>
    )
  }
  if (days <= 7) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
        {days} days left
      </span>
    )
  }
  return (
    <span className="text-xs font-medium text-gray-600">
      {days} days left
    </span>
  )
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

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 overflow-hidden group">

      {/* ── Image ── */}
      <Link to={detailUrl} className="block relative aspect-[4/3] bg-gray-100 overflow-hidden">
        {property.images.length > 0 ? (
          <img
            src={property.images[0]}
            alt={property.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="flex flex-col items-center justify-center w-full h-full gap-2 bg-gradient-to-br from-gray-100 to-gray-200">
            <svg className="h-10 w-10 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
              <polyline strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} points="9 22 9 12 15 12 15 22" />
            </svg>
            <span className="text-xs text-gray-400">No image</span>
          </div>
        )}

        {/* Overlay badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
          {property.auction_mode === 'online' && (
            <span className="bg-blue-600/90 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-0.5 rounded-full shadow">
              Online Auction
            </span>
          )}
          {property.auction_mode === 'sarfaesi' && (
            <span className="bg-purple-600/90 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-0.5 rounded-full shadow">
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
              'absolute top-2.5 right-2.5 p-1.5 rounded-full shadow-sm transition-all',
              isSaved
                ? 'bg-red-500 text-white'
                : 'bg-white/90 backdrop-blur-sm text-gray-500 hover:bg-white hover:text-red-500',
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
      </Link>

      {/* ── Body ── */}
      <div className="p-4">
        {/* Type badge */}
        <div className="flex items-center gap-2 mb-2">
          <span className={clsx(
            'text-[10px] font-semibold px-2 py-0.5 rounded-full',
            TYPE_COLOR[property.property_type] ?? 'bg-gray-100 text-gray-600',
          )}>
            {TYPE_LABEL[property.property_type] ?? property.property_type}
          </span>
          {property.area_sqft && (
            <span className="text-[10px] text-gray-400 font-medium">
              {property.area_sqft.toLocaleString('en-IN')} sq ft
            </span>
          )}
        </div>

        {/* Title */}
        <Link to={detailUrl}>
          <h3 className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2 hover:text-primary transition-colors">
            {property.title}
          </h3>
        </Link>

        {/* Location */}
        <p className="mt-1 text-xs text-gray-500 flex items-center gap-1">
          <svg className="h-3 w-3 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span className="truncate">{[property.city, property.state].filter(Boolean).join(', ')}</span>
        </p>

        {/* Price + auction info */}
        <div className="mt-3 pt-3 border-t border-gray-100">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide font-medium mb-0.5">Reserve Price</p>
              <p className="text-base font-bold text-gray-900">{formatINRShort(property.reserve_price)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-gray-400 uppercase tracking-wide font-medium mb-1">Auction</p>
              <AuctionCountdown days={daysLeft} />
            </div>
          </div>
        </div>

        {/* Bank name */}
        <p className="mt-2.5 text-[10px] text-gray-400 truncate flex items-center gap-1">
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
