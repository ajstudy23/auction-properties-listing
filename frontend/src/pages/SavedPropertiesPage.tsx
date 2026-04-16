import { useState, useMemo } from 'react'
import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyType } from '@/types'
import PropertyCard from '@/components/properties/PropertyCard'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { Link } from 'react-router-dom'
import { formatINRShort, daysUntil } from '@/lib/utils'

type SortKey = 'auction_date' | 'price_asc' | 'price_desc' | 'newest'

const TYPE_OPTIONS: { value: PropertyType | 'all'; label: string }[] = [
  { value: 'all',         label: 'All Types' },
  { value: 'residential', label: 'Residential' },
  { value: 'commercial',  label: 'Commercial' },
  { value: 'industrial',  label: 'Industrial' },
  { value: 'land',        label: 'Land / Plot' },
  { value: 'vehicle',     label: 'Vehicle' },
  { value: 'other',       label: 'Other' },
]

export default function SavedPropertiesPage() {
  const [sortBy, setSortBy] = useState<SortKey>('auction_date')
  const [filterType, setFilterType] = useState<PropertyType | 'all'>('all')
  const [filterUpcoming, setFilterUpcoming] = useState(false)

  const { data, isLoading } = useQuery('saved-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
    return res.data.data
  })

  const all = data ?? []

  const filtered = useMemo(() => {
    let list = [...all]
    if (filterType !== 'all') list = list.filter((p) => p.property_type === filterType)
    if (filterUpcoming) list = list.filter((p) => daysUntil(p.auction_date) >= 0)
    list.sort((a, b) => {
      if (sortBy === 'auction_date') return a.auction_date.localeCompare(b.auction_date)
      if (sortBy === 'price_asc')   return a.reserve_price - b.reserve_price
      if (sortBy === 'price_desc')  return b.reserve_price - a.reserve_price
      return b.created_at.localeCompare(a.created_at)
    })
    return list
  }, [all, filterType, filterUpcoming, sortBy])

  const upcomingCount = all.filter((p) => daysUntil(p.auction_date) >= 0).length
  const urgentCount   = all.filter((p) => { const d = daysUntil(p.auction_date); return d >= 0 && d <= 3 }).length
  const totalValue    = all.reduce((s, p) => s + p.reserve_price, 0)

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Saved Properties</h1>
          <p className="text-sm text-gray-500 mt-0.5">Properties you've bookmarked for upcoming auctions.</p>
        </div>
        <Link
          to="/properties"
          className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 border border-emerald-200 px-3.5 py-2 rounded-xl hover:bg-emerald-50 transition-colors flex-shrink-0"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Browse More
        </Link>
      </div>

      {/* Summary pills */}
      {all.length > 0 && (
        <div className="flex flex-wrap gap-3 mb-6">
          <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-xl px-4 py-2.5">
            <span className="text-lg font-bold text-gray-900">{all.length}</span>
            <span className="text-xs text-gray-500">saved</span>
          </div>
          <div className="flex items-center gap-2 bg-blue-50 border border-blue-100 rounded-xl px-4 py-2.5">
            <span className="text-lg font-bold text-blue-700">{upcomingCount}</span>
            <span className="text-xs text-blue-600">upcoming</span>
          </div>
          {urgentCount > 0 && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-100 rounded-xl px-4 py-2.5">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-lg font-bold text-red-700">{urgentCount}</span>
              <span className="text-xs text-red-600">in ≤3 days!</span>
            </div>
          )}
          {all.length > 0 && (
            <div className="flex items-center gap-2 bg-violet-50 border border-violet-100 rounded-xl px-4 py-2.5">
              <span className="text-xs text-violet-600">Total reserve:</span>
              <span className="text-sm font-bold text-violet-700">{formatINRShort(totalValue)}</span>
            </div>
          )}
        </div>
      )}

      {/* Filters + sort */}
      {all.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 mb-6">
          {/* Type filter */}
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as PropertyType | 'all')}
            className="text-sm border border-gray-200 rounded-xl px-3 py-1.5 text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400"
          >
            {TYPE_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          {/* Upcoming toggle */}
          <button
            onClick={() => setFilterUpcoming((v) => !v)}
            className={`flex items-center gap-1.5 text-sm px-3.5 py-1.5 rounded-xl border transition-colors ${
              filterUpcoming
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
            </svg>
            Upcoming only
          </button>

          {/* Sort */}
          <div className="ml-auto">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="text-sm border border-gray-200 rounded-xl px-3 py-1.5 text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400"
            >
              <option value="auction_date">Sort: Auction Date</option>
              <option value="price_asc">Sort: Price Low → High</option>
              <option value="price_desc">Sort: Price High → Low</option>
              <option value="newest">Sort: Newest Saved</option>
            </select>
          </div>

          {/* Result count */}
          {(filterType !== 'all' || filterUpcoming) && (
            <span className="text-xs text-gray-400">
              {filtered.length} of {all.length}
            </span>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
      ) : all.length === 0 ? (
        <EmptyState
          title="No saved properties"
          description="Save properties while browsing to track upcoming auctions and get back to them quickly."
          action={<Link to="/properties" className="btn-primary">Browse Properties</Link>}
        />
      ) : filtered.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-sm text-gray-500">No properties match the current filters.</p>
          <button
            onClick={() => { setFilterType('all'); setFilterUpcoming(false) }}
            className="mt-2 text-sm text-emerald-600 hover:underline font-medium"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((p) => (
            <PropertyCard key={p.property_id} property={p} isSaved />
          ))}
        </div>
      )}
    </div>
  )
}
