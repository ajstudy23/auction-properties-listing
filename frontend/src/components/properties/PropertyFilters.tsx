import { useState, useEffect } from 'react'
import { useQuery } from 'react-query'
import clsx from 'clsx'
import api from '@/lib/api'
import type { PropertyFilters, PropertyType, AuctionMode, ApiResponse } from '@/types'

interface MetaBank { bank_name: string; bank_slug: string; count: number }
interface MetaCity { state: string; state_code: string; cities: { city: string; city_slug: string; count: number }[] }

interface Props {
  value: Omit<PropertyFilters, 'page_token'>
  onChange: (f: Omit<PropertyFilters, 'page_token'>) => void
}

const PROPERTY_TYPES: { value: PropertyType; label: string; icon: string }[] = [
  { value: 'residential', label: 'Residential', icon: '🏠' },
  { value: 'commercial',  label: 'Commercial',  icon: '🏢' },
  { value: 'industrial',  label: 'Industrial',  icon: '🏭' },
  { value: 'land',        label: 'Land / Plot', icon: '🌳' },
  { value: 'vehicle',     label: 'Vehicle',     icon: '🚗' },
  { value: 'other',       label: 'Other',       icon: '📦' },
]

const PRICE_PRESETS = [
  { label: '< ₹25L',   max: 2_500_000,  min: undefined },
  { label: '< ₹50L',   max: 5_000_000,  min: undefined },
  { label: '< ₹1Cr',   max: 10_000_000, min: undefined },
  { label: '< ₹2Cr',   max: 20_000_000, min: undefined },
  { label: '₹5Cr+',    max: undefined,  min: 50_000_000 },
]

function toIsoDate(d: Date) {
  return d.toISOString().split('T')[0]
}

function getDatePresets() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const weekEnd = new Date(today)
  weekEnd.setDate(today.getDate() + (7 - today.getDay()))

  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0)

  const next30 = new Date(today)
  next30.setDate(today.getDate() + 30)

  return [
    { label: 'Today',       from: toIsoDate(today),  to: toIsoDate(today)    },
    { label: 'This Week',   from: toIsoDate(today),  to: toIsoDate(weekEnd)  },
    { label: 'This Month',  from: toIsoDate(today),  to: toIsoDate(monthEnd) },
    { label: 'Next 30 Days',from: toIsoDate(today),  to: toIsoDate(next30)   },
  ]
}

export default function PropertyFiltersPanel({ value, onChange }: Props) {
  const [local, setLocal] = useState<Omit<PropertyFilters, 'page_token'>>(value)
  const [minInput, setMinInput] = useState(value.min_price?.toString() ?? '')
  const [maxInput, setMaxInput] = useState(value.max_price?.toString() ?? '')

  // Sync local state when parent resets filters
  useEffect(() => {
    setLocal(value)
    setMinInput(value.min_price?.toString() ?? '')
    setMaxInput(value.max_price?.toString() ?? '')
  }, [value])

  const { data: banks = [] } = useQuery<MetaBank[]>(
    'meta-banks',
    async () => (await api.get<ApiResponse<MetaBank[]>>('/meta/banks')).data.data,
    { staleTime: 10 * 60 * 1000 },
  )

  const { data: citiesData = [] } = useQuery<MetaCity[]>(
    'meta-cities',
    async () => (await api.get<ApiResponse<MetaCity[]>>('/meta/cities')).data.data,
    { staleTime: 10 * 60 * 1000 },
  )

  const stateOptions = citiesData.map(c => ({ label: c.state, value: c.state_code }))
  const cityOptions  = (citiesData.find(c => c.state_code === local.state)?.cities ?? [])
    .map(c => ({ label: c.city, value: c.city_slug }))

  const datePresets = getDatePresets()

  // Count active filters (exclude limit and sort_by)
  const activeCount = Object.entries(local).filter(
    ([k, v]) => k !== 'limit' && k !== 'sort_by' && v !== undefined && v !== '',
  ).length

  const update = (patch: Partial<Omit<PropertyFilters, 'page_token'>>) =>
    setLocal(prev => ({ ...prev, ...patch }))

  const toggleType = (t: PropertyType) =>
    update({ type: local.type === t ? undefined : t })

  const toggleMode = (m: AuctionMode) =>
    update({ auction_mode: local.auction_mode === m ? undefined : m })

  const applyPreset = (preset: typeof PRICE_PRESETS[0]) => {
    const min = preset.min
    const max = preset.max
    update({ min_price: min, max_price: max })
    setMinInput(min?.toString() ?? '')
    setMaxInput(max?.toString() ?? '')
  }

  const isPresetActive = (preset: typeof PRICE_PRESETS[0]) =>
    local.min_price === preset.min && local.max_price === preset.max

  const applyDatePreset = (preset: typeof datePresets[0]) =>
    update({ auction_date_from: preset.from, auction_date_to: preset.to })

  const isDatePresetActive = (preset: typeof datePresets[0]) =>
    local.auction_date_from === preset.from && local.auction_date_to === preset.to

  const handleApply = () => {
    const clean: Omit<PropertyFilters, 'page_token'> = { ...local }
    const minVal = minInput !== '' ? Number(minInput) : undefined
    const maxVal = maxInput !== '' ? Number(maxInput) : undefined
    if (minVal !== undefined && !isNaN(minVal)) clean.min_price = minVal
    else delete clean.min_price
    if (maxVal !== undefined && !isNaN(maxVal)) clean.max_price = maxVal
    else delete clean.max_price
    onChange({ ...clean, limit: 24 })
  }

  const handleClear = () => {
    const reset: Omit<PropertyFilters, 'page_token'> = { sort_by: local.sort_by, limit: 24 }
    setLocal(reset)
    setMinInput('')
    setMaxInput('')
    onChange(reset)
  }

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          Filters
          {activeCount > 0 && (
            <span className="bg-primary text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </h2>
        {activeCount > 0 && (
          <button type="button" onClick={handleClear}
            className="text-xs text-primary hover:underline font-medium">
            Clear all
          </button>
        )}
      </div>

      {/* ── Property Type ── */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Property Type
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {PROPERTY_TYPES.map(({ value: t, label, icon }) => (
            <button
              key={t}
              type="button"
              onClick={() => toggleType(t)}
              className={clsx(
                'flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl border text-xs font-medium transition-all',
                local.type === t
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : 'border-gray-200 bg-gray-50 text-gray-600 hover:border-primary hover:bg-blue-50 hover:text-primary',
              )}
            >
              <span className="text-lg leading-none">{icon}</span>
              <span className="leading-tight text-center">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Location ── */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Location
        </p>
        <div className="space-y-2">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </span>
            <select
              className="input pl-9"
              value={local.state ?? ''}
              onChange={e => {
                const v = e.target.value
                update({ state: v || undefined, city: undefined })
              }}
            >
              <option value="">All States</option>
              {stateOptions.map(({ label, value }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          {local.state && (
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </span>
              <select
                className="input pl-9"
                value={local.city ?? ''}
                onChange={e => update({ city: e.target.value || undefined })}
              >
                <option value="">All Cities</option>
                {cityOptions.map(({ label, value }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* ── Budget ── */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Budget
        </p>
        {/* Quick presets */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {PRICE_PRESETS.map(preset => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset)}
              className={clsx(
                'text-xs px-3 py-1 rounded-full border font-medium transition-all',
                isPresetActive(preset)
                  ? 'border-primary bg-primary text-white'
                  : 'border-gray-300 text-gray-600 hover:border-primary hover:text-primary bg-white',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {/* Manual range */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Min Price (₹)</label>
            <input
              type="number"
              className="input"
              placeholder="No min"
              value={minInput}
              onChange={e => {
                setMinInput(e.target.value)
                setLocal(prev => ({ ...prev, min_price: undefined }))
              }}
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Max Price (₹)</label>
            <input
              type="number"
              className="input"
              placeholder="No max"
              value={maxInput}
              onChange={e => {
                setMaxInput(e.target.value)
                setLocal(prev => ({ ...prev, max_price: undefined }))
              }}
            />
          </div>
        </div>
      </div>

      {/* ── Auction Date ── */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Auction Date
        </p>
        {/* Quick presets */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {datePresets.map(preset => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyDatePreset(preset)}
              className={clsx(
                'text-xs px-3 py-1 rounded-full border font-medium transition-all',
                isDatePresetActive(preset)
                  ? 'border-primary bg-primary text-white'
                  : 'border-gray-300 text-gray-600 hover:border-primary hover:text-primary bg-white',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {/* Custom date range */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-gray-500 mb-1 block">From</label>
            <input
              type="date"
              className="input text-sm"
              value={local.auction_date_from ?? ''}
              onChange={e => update({ auction_date_from: e.target.value || undefined })}
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1 block">To</label>
            <input
              type="date"
              className="input text-sm"
              value={local.auction_date_to ?? ''}
              onChange={e => update({ auction_date_to: e.target.value || undefined })}
            />
          </div>
        </div>
      </div>

      {/* ── Bank ── */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Bank
        </p>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M3 10h18M3 14h18M3 6h18M3 18h18" />
            </svg>
          </span>
          <select
            className="input pl-9"
            value={local.bank ?? ''}
            onChange={e => update({ bank: e.target.value || undefined })}
          >
            <option value="">All Banks</option>
            {banks.map(b => (
              <option key={b.bank_slug} value={b.bank_slug}>
                {b.bank_name} ({b.count})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Auction Mode ── */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Auction Mode
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {([
            { value: 'physical' as AuctionMode, label: 'Physical', icon: '🏛️' },
            { value: 'online'   as AuctionMode, label: 'Online',   icon: '💻' },
            { value: 'sarfaesi' as AuctionMode, label: 'SARFAESI', icon: '⚖️' },
          ] as const).map(({ value: m, label, icon }) => (
            <button
              key={m}
              type="button"
              onClick={() => toggleMode(m)}
              className={clsx(
                'flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl border text-xs font-medium transition-all',
                local.auction_mode === m
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : 'border-gray-200 bg-gray-50 text-gray-600 hover:border-primary hover:bg-blue-50 hover:text-primary',
              )}
            >
              <span className="text-base leading-none">{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Apply Button ── */}
      <button
        type="button"
        onClick={handleApply}
        className="btn-primary w-full py-2.5 text-sm"
      >
        {activeCount > 0
          ? `Apply ${activeCount} Filter${activeCount !== 1 ? 's' : ''}`
          : 'Show All Properties'}
      </button>
    </div>
  )
}
