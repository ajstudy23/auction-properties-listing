import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import type { PropertyFilters } from '@/types'
import { useProperties } from '@/hooks/useProperties'
import PropertyCard from '@/components/properties/PropertyCard'
import PropertyFiltersPanel from '@/components/properties/PropertyFilters'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'

// Human-readable labels for active filter pills
const FILTER_LABELS: Record<string, string> = {
  state:             'State',
  city:              'City',
  type:              'Type',
  bank:              'Bank',
  min_price:         'Min Price',
  max_price:         'Max Price',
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
  { value: 'auction_date', label: 'Soonest Auction' },
  { value: 'price_asc',    label: 'Price: Low → High' },
  { value: 'price_desc',   label: 'Price: High → Low' },
  { value: 'newest',       label: 'Recently Added'     },
]

function formatFilterValue(key: string, value: string): string {
  if (key === 'type') return TYPE_LABELS[value] ?? value
  if (key === 'auction_mode') return MODE_LABELS[value] ?? value
  if (key === 'min_price') {
    const n = Number(value)
    if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)} Cr+`
    if (n >= 1_00_000)    return `₹${(n / 1_00_000).toFixed(0)} L+`
    return `₹${n.toLocaleString('en-IN')}+`
  }
  if (key === 'max_price') {
    const n = Number(value)
    if (n >= 1_00_00_000) return `under ₹${(n / 1_00_00_000).toFixed(1)} Cr`
    if (n >= 1_00_000)    return `under ₹${(n / 1_00_000).toFixed(0)} L`
    return `under ₹${n.toLocaleString('en-IN')}`
  }
  if (key === 'auction_date_from') return `From ${value}`
  if (key === 'auction_date_to')   return `To ${value}`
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

  const [filters, setFilters] = useState<Omit<PropertyFilters, 'page_token'>>(
    () => filtersFromParams(searchParams),
  )

  // Sync filters → URL
  useEffect(() => {
    setSearchParams(filtersToParams(filters), { replace: true })
  }, [filters, setSearchParams])

  // Lock body scroll when mobile sidebar is open
  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [sidebarOpen])

  const { data, isLoading, isFetchingNextPage, fetchNextPage, hasNextPage } = useProperties(filters)
  const allProperties = data?.pages.flatMap((p) => p.data) ?? []
  const totalLoaded   = allProperties.length

  const handleFilterChange = (f: Omit<PropertyFilters, 'page_token'>) => {
    setFilters({ ...f, limit: 24 })
    setSidebarOpen(false)
  }

  const handleSortChange = (sortBy: string) => {
    setFilters(prev => ({ ...prev, sort_by: sortBy as PropertyFilters['sort_by'] }))
  }

  // Active filter entries (excludes limit, sort_by, empty values)
  const activeFilters = Object.entries(filters).filter(
    ([k, v]) => k !== 'limit' && k !== 'sort_by' && v !== undefined && v !== '',
  )

  const removeFilter = (key: string) => {
    const next = { ...filters }
    delete next[key as keyof typeof next]
    setFilters(next)
  }

  // Count active filters for badge
  const activeFilterCount = activeFilters.length

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex items-start gap-6">

          {/* ── Desktop sidebar ── */}
          <aside className="hidden lg:block w-72 flex-shrink-0">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 sticky top-24">
              <PropertyFiltersPanel value={filters} onChange={handleFilterChange} />
            </div>
          </aside>

          {/* ── Main content ── */}
          <div className="flex-1 min-w-0">

            {/* ── Toolbar ── */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-4 py-3 mb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-lg font-bold text-gray-900">
                    Bank Auction Properties
                  </h1>
                  {!isLoading && (
                    <p className="text-sm text-gray-500">
                      {totalLoaded > 0
                        ? `${totalLoaded} propert${totalLoaded !== 1 ? 'ies' : 'y'} loaded${hasNextPage ? ' · more available' : ''}`
                        : 'No properties found'}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {/* Sort control */}
                  <select
                    className="input text-sm py-1.5 pr-8 min-w-[160px]"
                    value={filters.sort_by ?? 'auction_date'}
                    onChange={e => handleSortChange(e.target.value)}
                  >
                    {SORT_OPTIONS.map(({ value, label }) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>

                  {/* Mobile filter button */}
                  <button
                    className="lg:hidden relative btn-secondary flex items-center gap-2 py-1.5"
                    onClick={() => setSidebarOpen(true)}
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M3 4h18M7 8h10M10 12h4" />
                    </svg>
                    <span className="text-sm">Filters</span>
                    {activeFilterCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 bg-primary text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* ── Active filter pills ── */}
            {activeFilters.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {activeFilters.map(([k, v]) => (
                  <span
                    key={k}
                    className="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium px-3 py-1.5 rounded-full"
                  >
                    <span className="text-blue-500 font-normal">{FILTER_LABELS[k] ?? k}:</span>
                    {formatFilterValue(k, String(v))}
                    <button
                      onClick={() => removeFilter(k)}
                      className="text-blue-400 hover:text-blue-700 ml-0.5 leading-none flex-shrink-0"
                      aria-label={`Remove ${FILTER_LABELS[k] ?? k} filter`}
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </span>
                ))}
                <button
                  onClick={() => setFilters({ sort_by: filters.sort_by, limit: 24 })}
                  className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1.5 underline underline-offset-2"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* ── Property grid ── */}
            {isLoading ? (
              <div className="flex justify-center py-24">
                <Spinner className="h-8 w-8" />
              </div>
            ) : allProperties.length === 0 ? (
              <EmptyState
                title="No properties found"
                description="Try adjusting your filters to see more results."
                action={
                  <button
                    onClick={() => setFilters({ sort_by: filters.sort_by, limit: 24 })}
                    className="btn-primary"
                  >
                    Clear filters
                  </button>
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {allProperties.map((p) => (
                    <PropertyCard key={p.property_id} property={p} />
                  ))}
                </div>

                {hasNextPage && (
                  <div className="mt-8 flex justify-center">
                    <button
                      onClick={() => fetchNextPage()}
                      disabled={isFetchingNextPage}
                      className="btn-secondary min-w-[180px] py-2.5"
                    >
                      {isFetchingNextPage
                        ? <span className="flex items-center gap-2"><Spinner className="h-4 w-4" /> Loading…</span>
                        : 'Load more properties'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Mobile filter overlay ── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          {/* Panel slides in from right */}
          <div className={clsx(
            'relative ml-auto w-full max-w-sm bg-white h-full overflow-y-auto shadow-2xl',
            'flex flex-col',
          )}>
            {/* Mobile panel header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2">
                <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M3 4h18M7 8h10M10 12h4" />
                </svg>
                <span className="font-semibold text-gray-900">Filter Properties</span>
              </div>
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                aria-label="Close filters"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {/* Filter panel */}
            <div className="flex-1 p-5">
              <PropertyFiltersPanel value={filters} onChange={handleFilterChange} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
