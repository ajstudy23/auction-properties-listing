import { useState } from 'react'
import { useQuery } from 'react-query'
import { Link } from 'react-router-dom'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyType } from '@/types'
import PropertyCard from '@/components/properties/PropertyCard'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { formatINRShort, daysUntil } from '@/lib/utils'

// ── Type config ───────────────────────────────────────────────────────────────
const TYPE_CONFIG: Record<PropertyType, { label: string; color: string; bg: string; bar: string; icon: string }> = {
  residential: { label: 'Residential', color: 'text-emerald-700', bg: 'bg-emerald-50', bar: 'bg-emerald-500', icon: '🏠' },
  commercial:  { label: 'Commercial',  color: 'text-blue-700',    bg: 'bg-blue-50',    bar: 'bg-blue-500',    icon: '🏢' },
  industrial:  { label: 'Industrial',  color: 'text-orange-700',  bg: 'bg-orange-50',  bar: 'bg-orange-500',  icon: '🏭' },
  land:        { label: 'Land / Plot', color: 'text-amber-700',   bg: 'bg-amber-50',   bar: 'bg-amber-500',   icon: '🌳' },
  vehicle:     { label: 'Vehicle',     color: 'text-violet-700',  bg: 'bg-violet-50',  bar: 'bg-violet-500',  icon: '🚗' },
  other:       { label: 'Other',       color: 'text-gray-700',    bg: 'bg-gray-50',    bar: 'bg-gray-400',    icon: '📦' },
}

// ── Stat card ──────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, accent, icon }: {
  label: string; value: string | number; sub?: string; accent: string; icon: React.ReactNode
}) {
  return (
    <div className={`relative bg-white rounded-2xl border border-gray-100 p-5 shadow-sm overflow-hidden`}>
      <div className={`absolute inset-x-0 top-0 h-0.5 ${accent}`} />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-2xl font-bold text-gray-900 tracking-tight">{value}</p>
          <p className="text-xs text-gray-500 mt-1 font-medium">{label}</p>
          {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
        </div>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm ${accent}`}>
          {icon}
        </div>
      </div>
    </div>
  )
}

type SortKey = 'auction_date' | 'price_asc' | 'price_desc' | 'newest'

export default function InvestorPortfolioPage() {
  const [filterType, setFilterType] = useState<PropertyType | 'all'>('all')
  const [sort, setSort] = useState<SortKey>('auction_date')

  const { data: saved, isLoading } = useQuery('saved-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
    return res.data.data
  })

  const all = saved ?? []
  const totalValue = all.reduce((sum, p) => sum + p.reserve_price, 0)
  const upcoming = all.filter((p) => daysUntil(p.auction_date) >= 0)
  const urgent = upcoming.filter((p) => daysUntil(p.auction_date) <= 7)

  // Type breakdown
  const byType = all.reduce<Record<string, number>>((acc, p) => {
    acc[p.property_type] = (acc[p.property_type] ?? 0) + 1
    return acc
  }, {})
  const maxTypeCount = Math.max(...Object.values(byType), 1)

  // Filtered + sorted
  const filtered = (filterType === 'all' ? all : all.filter((p) => p.property_type === filterType))
    .slice()
    .sort((a, b) => {
      if (sort === 'auction_date') return a.auction_date.localeCompare(b.auction_date)
      if (sort === 'price_asc')   return a.reserve_price - b.reserve_price
      if (sort === 'price_desc')  return b.reserve_price - a.reserve_price
      return b.created_at.localeCompare(a.created_at)
    })

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Investment Portfolio</h1>
        <p className="text-sm text-gray-500 mt-1">Track and analyse your saved bank auction properties.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Tracked Properties"
          value={all.length}
          accent="bg-emerald-500"
          icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" /></svg>}
        />
        <StatCard
          label="Upcoming Auctions"
          value={upcoming.length}
          sub={urgent.length > 0 ? `${urgent.length} in next 7 days` : undefined}
          accent="bg-blue-500"
          icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" /></svg>}
        />
        <StatCard
          label="Total Reserve Value"
          value={all.length > 0 ? formatINRShort(totalValue) : '—'}
          sub={all.length > 0 ? `Avg ${formatINRShort(totalValue / all.length)}` : undefined}
          accent="bg-violet-500"
          icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>}
        />
        <StatCard
          label="Property Types"
          value={Object.keys(byType).length}
          sub={all.length > 0 ? 'diversified' : undefined}
          accent="bg-amber-500"
          icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" /></svg>}
        />
      </div>

      {/* Type breakdown */}
      {Object.keys(byType).length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-4">Portfolio Breakdown by Type</h2>
          <div className="space-y-3">
            {Object.entries(byType)
              .sort(([, a], [, b]) => b - a)
              .map(([type, count]) => {
                const cfg = TYPE_CONFIG[type as PropertyType] ?? TYPE_CONFIG.other
                const pct = Math.round((count / all.length) * 100)
                return (
                  <button
                    key={type}
                    onClick={() => setFilterType(filterType === type as PropertyType ? 'all' : type as PropertyType)}
                    className={`w-full group flex items-center gap-3 p-2.5 rounded-xl transition-colors ${
                      filterType === type ? `${cfg.bg} border border-current/10` : 'hover:bg-gray-50'
                    }`}
                  >
                    <span className="text-base">{cfg.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-xs font-semibold ${cfg.color}`}>{cfg.label}</span>
                        <span className="text-xs text-gray-500">{count} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${cfg.bar}`}
                          style={{ width: `${(count / maxTypeCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  </button>
                )
              })}
          </div>
          {filterType !== 'all' && (
            <button
              onClick={() => setFilterType('all')}
              className="mt-3 text-xs text-gray-500 hover:text-gray-700 font-medium"
            >
              ← Show all types
            </button>
          )}
        </div>
      )}

      {/* Urgent auction alert */}
      {urgent.length > 0 && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-100 rounded-2xl p-4">
          <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-red-800">
              {urgent.length} auction{urgent.length > 1 ? 's' : ''} closing within 7 days
            </p>
            <p className="text-xs text-red-600 mt-0.5">Check the listings below and prepare your bids.</p>
          </div>
        </div>
      )}

      {/* Sort + filter bar */}
      {all.length > 0 && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-gray-500">
            Showing <span className="font-semibold text-gray-900">{filtered.length}</span> {filterType !== 'all' ? (TYPE_CONFIG[filterType as PropertyType]?.label ?? filterType) : ''} propert{filtered.length === 1 ? 'y' : 'ies'}
          </p>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="text-sm border border-gray-200 rounded-xl px-3 py-1.5 text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400"
          >
            <option value="auction_date">Sort: Auction Date</option>
            <option value="price_asc">Sort: Price Low → High</option>
            <option value="price_desc">Sort: Price High → Low</option>
            <option value="newest">Sort: Newest Saved</option>
          </select>
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
      ) : all.length === 0 ? (
        <EmptyState
          title="No properties tracked"
          description="Save properties while browsing to track them in your portfolio and get insights on your watchlist."
          action={<Link to="/properties" className="btn-primary">Browse Auctions</Link>}
        />
      ) : filtered.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-sm text-gray-500">No {TYPE_CONFIG[filterType as PropertyType]?.label ?? filterType} properties saved.</p>
          <button onClick={() => setFilterType('all')} className="mt-2 text-sm text-emerald-600 hover:underline font-medium">Show all</button>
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
