import { useState, useEffect, useRef } from 'react'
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
  { label: '< ₹25L', max: 2_500_000,  min: undefined },
  { label: '< ₹50L', max: 5_000_000,  min: undefined },
  { label: '< ₹1Cr', max: 10_000_000, min: undefined },
  { label: '< ₹2Cr', max: 20_000_000, min: undefined },
  { label: '₹5Cr+',  max: undefined,  min: 50_000_000 },
]

function toIsoDate(d: Date) {
  return d.toISOString().split('T')[0]
}

function getDatePresets() {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const weekEnd  = new Date(today); weekEnd.setDate(today.getDate() + (7 - today.getDay()))
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0)
  const next30   = new Date(today); next30.setDate(today.getDate() + 30)
  return [
    { label: 'Today',        from: toIsoDate(today), to: toIsoDate(today)    },
    { label: 'This Week',    from: toIsoDate(today), to: toIsoDate(weekEnd)  },
    { label: 'This Month',   from: toIsoDate(today), to: toIsoDate(monthEnd) },
    { label: 'Next 30 Days', from: toIsoDate(today), to: toIsoDate(next30)   },
  ]
}

export default function PropertyFiltersPanel({ value, onChange }: Props) {
  // Price inputs get their own local state with debounce; everything else fires immediately.
  const [minInput, setMinInput] = useState(value.min_price?.toString() ?? '')
  const [maxInput, setMaxInput] = useState(value.max_price?.toString() ?? '')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Sync inputs when parent resets filters externally
  useEffect(() => {
    setMinInput(value.min_price?.toString() ?? '')
    setMaxInput(value.max_price?.toString() ?? '')
  }, [value.min_price, value.max_price])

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
  const cityOptions  = (citiesData.find(c => c.state_code === value.state)?.cities ?? [])
    .map(c => ({ label: c.city, value: c.city_slug }))

  const datePresets  = getDatePresets()
  const activeCount  = Object.entries(value).filter(
    ([k, v]) => k !== 'limit' && k !== 'sort_by' && v !== undefined && v !== '',
  ).length

  // Direct update — fires onChange immediately
  const apply = (patch: Partial<Omit<PropertyFilters, 'page_token'>>) => {
    onChange({ ...value, ...patch, limit: 24 })
  }

  const toggleType = (t: PropertyType) =>
    apply({ type: value.type === t ? undefined : t })

  const toggleMode = (m: AuctionMode) =>
    apply({ auction_mode: value.auction_mode === m ? undefined : m })

  const applyPreset = (preset: typeof PRICE_PRESETS[0]) => {
    setMinInput(preset.min?.toString() ?? '')
    setMaxInput(preset.max?.toString() ?? '')
    apply({ min_price: preset.min, max_price: preset.max })
  }

  const applyDatePreset = (preset: ReturnType<typeof getDatePresets>[0]) =>
    apply({ auction_date_from: preset.from, auction_date_to: preset.to })

  // Debounced price input — wait 600 ms after last keystroke
  const handlePriceInput = (field: 'min_price' | 'max_price', raw: string) => {
    if (field === 'min_price') setMinInput(raw)
    else setMaxInput(raw)

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      const minVal = field === 'min_price' ? (raw !== '' ? Number(raw) : undefined)
                                           : (minInput !== '' ? Number(minInput) : undefined)
      const maxVal = field === 'max_price' ? (raw !== '' ? Number(raw) : undefined)
                                           : (maxInput !== '' ? Number(maxInput) : undefined)
      apply({
        min_price: minVal && !isNaN(minVal) ? minVal : undefined,
        max_price: maxVal && !isNaN(maxVal) ? maxVal : undefined,
      })
    }, 600)
  }

  const handleClear = () => {
    setMinInput(''); setMaxInput('')
    onChange({ sort_by: value.sort_by, limit: 24 })
  }

  const isPresetActive = (p: typeof PRICE_PRESETS[0]) =>
    value.min_price === p.min && value.max_price === p.max

  const isDatePresetActive = (p: ReturnType<typeof getDatePresets>[0]) =>
    value.auction_date_from === p.from && value.auction_date_to === p.to

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-ink-900 flex items-center gap-2 text-sm">
          Filters
          {activeCount > 0 && (
            <span className="bg-primary text-white text-[10px] font-bold rounded-full w-4.5 h-4.5 w-[18px] h-[18px] flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </h2>
        {activeCount > 0 && (
          <button type="button" onClick={handleClear}
            className="text-xs text-primary hover:text-primary-600 font-medium">
            Clear all
          </button>
        )}
      </div>

      {/* Property Type */}
      <div>
        <p className="text-[10px] font-bold text-ink-400 uppercase tracking-widest mb-2">Property Type</p>
        <div className="grid grid-cols-3 gap-1.5">
          {PROPERTY_TYPES.map(({ value: t, label, icon }) => (
            <button
              key={t}
              type="button"
              onClick={() => toggleType(t)}
              className={clsx(
                'flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl border text-xs font-medium transition-all',
                value.type === t
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : 'border-ink-200 bg-ink-50 text-ink-600 hover:border-primary hover:bg-primary-50 hover:text-primary',
              )}
            >
              <span className="text-lg leading-none">{icon}</span>
              <span className="leading-tight text-center">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Location */}
      <div>
        <p className="text-[10px] font-bold text-ink-400 uppercase tracking-widest mb-2">Location</p>
        <div className="space-y-2">
          <select
            className="input text-sm"
            value={value.state ?? ''}
            onChange={e => apply({ state: e.target.value || undefined, city: undefined })}
          >
            <option value="">All States</option>
            {stateOptions.map(({ label, value: v }) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>

          {value.state && (
            <select
              className="input text-sm"
              value={value.city ?? ''}
              onChange={e => apply({ city: e.target.value || undefined })}
            >
              <option value="">All Cities</option>
              {cityOptions.map(({ label, value: v }) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Budget */}
      <div>
        <p className="text-[10px] font-bold text-ink-400 uppercase tracking-widest mb-2">Budget</p>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {PRICE_PRESETS.map(preset => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset)}
              className={clsx(
                'text-xs px-2.5 py-1 rounded-full border font-medium transition-all',
                isPresetActive(preset)
                  ? 'border-primary bg-primary text-white'
                  : 'border-ink-200 text-ink-600 hover:border-primary hover:text-primary bg-white',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-ink-400 mb-1 block font-medium">Min (₹)</label>
            <input
              type="number"
              className="input text-sm"
              placeholder="No min"
              value={minInput}
              onChange={e => handlePriceInput('min_price', e.target.value)}
            />
          </div>
          <div>
            <label className="text-[10px] text-ink-400 mb-1 block font-medium">Max (₹)</label>
            <input
              type="number"
              className="input text-sm"
              placeholder="No max"
              value={maxInput}
              onChange={e => handlePriceInput('max_price', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Auction Date */}
      <div>
        <p className="text-[10px] font-bold text-ink-400 uppercase tracking-widest mb-2">Auction Date</p>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {datePresets.map(preset => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyDatePreset(preset)}
              className={clsx(
                'text-xs px-2.5 py-1 rounded-full border font-medium transition-all',
                isDatePresetActive(preset)
                  ? 'border-primary bg-primary text-white'
                  : 'border-ink-200 text-ink-600 hover:border-primary hover:text-primary bg-white',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-ink-400 mb-1 block font-medium">From</label>
            <input
              type="date"
              className="input text-sm"
              value={value.auction_date_from ?? ''}
              onChange={e => apply({ auction_date_from: e.target.value || undefined })}
            />
          </div>
          <div>
            <label className="text-[10px] text-ink-400 mb-1 block font-medium">To</label>
            <input
              type="date"
              className="input text-sm"
              value={value.auction_date_to ?? ''}
              onChange={e => apply({ auction_date_to: e.target.value || undefined })}
            />
          </div>
        </div>
      </div>

      {/* Bank */}
      <div>
        <p className="text-[10px] font-bold text-ink-400 uppercase tracking-widest mb-2">Bank</p>
        <select
          className="input text-sm"
          value={value.bank ?? ''}
          onChange={e => apply({ bank: e.target.value || undefined })}
        >
          <option value="">All Banks</option>
          {banks.map(b => (
            <option key={b.bank_slug} value={b.bank_slug}>
              {b.bank_name} ({b.count})
            </option>
          ))}
        </select>
      </div>

      {/* Auction Mode */}
      <div>
        <p className="text-[10px] font-bold text-ink-400 uppercase tracking-widest mb-2">Auction Mode</p>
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
                value.auction_mode === m
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : 'border-ink-200 bg-ink-50 text-ink-600 hover:border-primary hover:bg-primary-50 hover:text-primary',
              )}
            >
              <span className="text-base leading-none">{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

    </div>
  )
}
