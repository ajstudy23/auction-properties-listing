import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from 'react-query'
import clsx from 'clsx'
import type { PropertyFilters, Property, ApiResponse } from '@/types'
import { useProperties } from '@/hooks/useProperties'
import PropertyCard from '@/components/properties/PropertyCard'
import PropertyFiltersPanel from '@/components/properties/PropertyFilters'
import Spinner from '@/components/ui/Spinner'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

const FILTER_LABELS: Record<string, string> = {
  state:             'State',
  city:              'City',
  type:              'Type',
  bank:              'Bank',
  min_price:         'Min',
  max_price:         'Max',
  auction_date_from: 'From',
  auction_date_to:   'To',
  auction_mode:      'Mode',
}

const TYPE_LABELS: Record<string, string> = {
  residential: 'Residential',
  commercial:  'Commercial',
  industrial:  'Industrial',
  land:        'Land / Plot',
  vehicle:     'Vehicle',
  other:       'Other',
}

const MODE_LABELS: Record<string, string> = {
  physical: 'Physical',
  online:   'Online',
  sarfaesi: 'SARFAESI',
}

const SORT_OPTIONS = [
  { value: 'auction_date', label: 'Soonest Auction'   },
  { value: 'price_asc',    label: 'Price: Low → High' },
  { value: 'price_desc',   label: 'Price: High → Low' },
  { value: 'newest',       label: 'Recently Added'    },
]

function formatFilterValue(key: string, value: string): string {
  if (key === 'type')         return TYPE_LABELS[value] ?? value
  if (key === 'auction_mode') return MODE_LABELS[value] ?? value
  if (key === 'min_price') {
    const n = Number(value)
    if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)} Cr+`
    if (n >= 1_00_000)    return `₹${(n / 1_00_000).toFixed(0)} L+`
    return `₹${n.toLocaleString('en-IN')}+`
  }
  if (key === 'max_price') {
    const n = Number(value)
    if (n >= 1_00_00_000) return `< ₹${(n / 1_00_00_000).toFixed(1)} Cr`
    if (n >= 1_00_000)    return `< ₹${(n / 1_00_000).toFixed(0)} L`
    return `< ₹${n.toLocaleString('en-IN')}`
  }
  if (key === 'auction_date_from') return value
  if (key === 'auction_date_to')   return value
  return value
}

function filtersFromParams(params: URLSearchParams): Omit<PropertyFilters, 'page_token'> {
  const f: Omit<PropertyFilters, 'page_token'> = {}
  const str = (key: string) => params.get(key) || undefined
  const num = (key: string) => { const v = params.get(key); return v ? Number(v) : undefined }
  f.state             = str('state')
  f.city              = str('city')
  f.type              = str('type') as PropertyFilters['type']
  f.bank              = str('bank')
  f.min_price         = num('min_price')
  f.max_price         = num('max_price')
  f.auction_date_from = str('auction_date_from')
  f.auction_date_to   = str('auction_date_to')
  f.auction_mode      = str('auction_mode') as PropertyFilters['auction_mode']
  f.sort_by           = (str('sort_by') as PropertyFilters['sort_by']) || 'auction_date'
  f.limit             = 24
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as typeof f
}

function filtersToParams(f: Omit<PropertyFilters, 'page_token'>): URLSearchParams {
  const p = new URLSearchParams()
  Object.entries(f).forEach(([k, v]) => {
    if (v !== undefined && k !== 'limit') p.set(k, String(v))
  })
  return p
}

export default function PropertiesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [sidebarOpen, setSidebarOpen]   = useState(false)
  const { isAuthenticated } = useAuthStore()

  const { data: savedData } = useQuery(
    'saved-properties',
    async () => {
      const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
      return res.data.data
    },
    { enabled: isAuthenticated },
  )
  const savedIds = new Set((savedData ?? []).map((p) => p.property_id))

  const [filters, setFilters] = useState<Omit<PropertyFilters, 'page_token'>>(
    () => filtersFromParams(searchParams),
  )

  useEffect(() => {
    setSearchParams(filtersToParams(filters), { replace: true })
  }, [filters, setSearchParams])

  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [sidebarOpen])

  const { data, isLoading, isFetchingNextPage, fetchNextPage, hasNextPage } = useProperties(filters)
  const allProperties = data?.pages.flatMap((p) => p.data) ?? []
  const totalLoaded   = allProperties.length

  const handleFilterChange = (f: Omit<PropertyFilters, 'page_token'>) => {
    setFilters({ ...f, limit: 24 })
  }

  const activeFilters = Object.entries(filters).filter(
    ([k, v]) => k !== 'limit' && k !== 'sort_by' && v !== undefined && v !== '',
  )
  const activeFilterCount = activeFilters.length

  const removeFilter = (key: string) => {
    const next = { ...filters }
    delete next[key as keyof typeof next]
    setFilters(next)
  }

  return (
    <div className="min-h-screen bg-white">

      {/* ── Page header ── */}
      <div className="bg-primary-50 border-b border-primary/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-ink-900 tracking-tight">Bank Auction Properties</h1>
            <p className="text-sm text-ink-500 mt-0.5">
              {isLoading
                ? 'Loading listings…'
                : totalLoaded > 0
                ? `${totalLoaded} propert${totalLoaded !== 1 ? 'ies' : 'y'} loaded${hasNextPage ? ', more available' : ''}`
                : 'No properties match your filters'}
            </p>
          </div>

          {/* Sort + mobile filter trigger */}
          <div className="flex items-center gap-2">
            <select
              className="input text-sm py-2 pr-8 min-w-[170px]"
              value={filters.sort_by ?? 'auction_date'}
              onChange={e => setFilters(prev => ({ ...prev, sort_by: e.target.value as PropertyFilters['sort_by'] }))}
            >
              {SORT_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>

            <button
              className="lg:hidden relative btn-secondary flex items-center gap-2 py-2"
              onClick={() => setSidebarOpen(true)}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M7 8h10M10 12h4" />
              </svg>
              Filters
              {activeFilterCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-primary text-white text-[10px] font-bold rounded-full w-[18px] h-[18px] flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Active filter pills */}
        {activeFilters.length > 0 && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-3 flex flex-wrap gap-2">
            {activeFilters.map(([k, v]) => (
              <span
                key={k}
                className="inline-flex items-center gap-1 bg-white border border-primary/20 text-ink-700 text-xs font-medium px-2.5 py-1 rounded-full"
              >
                <span className="text-primary font-semibold">{FILTER_LABELS[k] ?? k}:</span>
                {formatFilterValue(k, String(v))}
                <button
                  onClick={() => removeFilter(k)}
                  className="text-ink-300 hover:text-primary ml-0.5 transition-colors"
                  aria-label={`Remove ${FILTER_LABELS[k]} filter`}
                >
                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </span>
            ))}
            <button
              onClick={() => setFilters({ sort_by: filters.sort_by, limit: 24 })}
              className="text-xs text-ink-400 hover:text-primary px-1.5 py-1 transition-colors"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* ── Body: sidebar + grid ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex items-start gap-6">

          {/* Desktop sidebar */}
          <aside className="hidden lg:block w-64 flex-shrink-0">
            <div className="bg-white rounded-xl border border-ink-100 shadow-sm p-5 sticky top-[82px]">
              <PropertyFiltersPanel value={filters} onChange={handleFilterChange} />
            </div>
          </aside>

          {/* Grid */}
          <div className="flex-1 min-w-0">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-28 gap-3">
                <Spinner className="h-8 w-8 text-primary" />
                <p className="text-sm text-ink-400">Finding properties…</p>
              </div>
            ) : allProperties.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="w-16 h-16 rounded-2xl bg-primary-50 flex items-center justify-center mb-4 text-3xl">🔍</div>
                <h3 className="text-base font-semibold text-ink-900 mb-1">No properties found</h3>
                <p className="text-sm text-ink-400 max-w-xs">Try adjusting your filters to see more results.</p>
                <button
                  onClick={() => setFilters({ sort_by: filters.sort_by, limit: 24 })}
                  className="mt-4 btn-primary"
                >
                  Clear all filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {allProperties.map((p) => (
                    <PropertyCard key={p.property_id} property={p} isSaved={savedIds.has(p.property_id)} />
                  ))}
                </div>

                {hasNextPage && (
                  <div className="mt-10 flex justify-center">
                    <button
                      onClick={() => fetchNextPage()}
                      disabled={isFetchingNextPage}
                      className="btn-secondary min-w-[200px] py-2.5 gap-2"
                    >
                      {isFetchingNextPage
                        ? <><Spinner className="h-4 w-4" /> Loading…</>
                        : 'Load more properties'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Mobile filter drawer ── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative ml-auto w-full max-w-[320px] bg-white h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-ink-100 sticky top-0 bg-white z-10">
              <span className="font-semibold text-ink-900 text-sm">Filter Properties</span>
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-full text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition-colors"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 p-5">
              <PropertyFiltersPanel value={filters} onChange={handleFilterChange} />
            </div>
            <div className="p-4 border-t border-ink-100 sticky bottom-0 bg-white">
              <button
                onClick={() => setSidebarOpen(false)}
                className="btn-dark w-full py-2.5"
              >
                View {totalLoaded} result{totalLoaded !== 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
