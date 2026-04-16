import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyStatus, PropertyType } from '@/types'
import { formatINRShort, formatDate } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import { useAuthStore } from '@/store/authStore'
import clsx from 'clsx'
import {
  Plus, Building2, Search, SlidersHorizontal, Eye, Pencil, Trash2,
  X, Calendar, MapPin, Landmark, ChevronDown, MoreHorizontal,
  CheckCircle2, Clock, Archive, TrendingDown, AlertCircle,
  Home, Briefcase, Factory, Layers, Car,
} from 'lucide-react'

// ─── Status config ────────────────────────────────────────────────────────────

const STATUS_OPTIONS: PropertyStatus[] = ['draft', 'active', 'archived', 'expired']

const STATUS: Record<string, {
  label: string
  bar: string       // left accent bar color
  pill: string      // inline pill background + text
  dot: string       // status dot
  Icon: React.ElementType
}> = {
  active:   { label: 'Active',   bar: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200',  dot: 'bg-emerald-500', Icon: CheckCircle2 },
  draft:    { label: 'Draft',    bar: 'bg-slate-300',   pill: 'bg-slate-100  text-slate-500   ring-slate-200',    dot: 'bg-slate-400',   Icon: Clock        },
  archived: { label: 'Archived', bar: 'bg-slate-400',   pill: 'bg-slate-100  text-slate-500   ring-slate-200',    dot: 'bg-slate-400',   Icon: Archive      },
  expired:  { label: 'Expired',  bar: 'bg-red-400',     pill: 'bg-red-50     text-red-600     ring-red-200',      dot: 'bg-red-400',     Icon: TrendingDown },
  pending:  { label: 'Pending',  bar: 'bg-amber-400',   pill: 'bg-amber-50   text-amber-700   ring-amber-200',    dot: 'bg-amber-400',   Icon: AlertCircle  },
}

// ─── Property type config ─────────────────────────────────────────────────────

const TYPE: Record<string, { label: string; color: string; Icon: React.ElementType }> = {
  residential: { label: 'Residential', color: 'bg-blue-50   text-blue-700   ring-blue-200',   Icon: Home      },
  commercial:  { label: 'Commercial',  color: 'bg-violet-50 text-violet-700 ring-violet-200', Icon: Briefcase },
  industrial:  { label: 'Industrial',  color: 'bg-orange-50 text-orange-700 ring-orange-200', Icon: Factory   },
  land:        { label: 'Land',        color: 'bg-green-50  text-green-700  ring-green-200',  Icon: Layers    },
  vehicle:     { label: 'Vehicle',     color: 'bg-cyan-50   text-cyan-700   ring-cyan-200',   Icon: Car       },
  other:       { label: 'Other',       color: 'bg-slate-50  text-slate-600  ring-slate-200',  Icon: Building2 },
}

// ─── Auction urgency chip ─────────────────────────────────────────────────────

function AuctionUrgency({ date }: { date: string }) {
  const days = Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000)
  const { label, cls } =
    days < 0  ? { label: `${Math.abs(days)}d ago`, cls: 'bg-red-50 text-red-600 ring-red-200' } :
    days === 0 ? { label: 'Today',                  cls: 'bg-red-50 text-red-600 ring-red-200' } :
    days === 1 ? { label: 'Tomorrow',               cls: 'bg-amber-50 text-amber-700 ring-amber-200' } :
    days <= 7  ? { label: `${days}d left`,           cls: 'bg-amber-50 text-amber-700 ring-amber-200' } :
    days <= 30 ? { label: `${days}d left`,           cls: 'bg-blue-50 text-blue-600 ring-blue-200' } :
                 { label: `${days}d left`,           cls: 'bg-slate-50 text-slate-500 ring-slate-200' }
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1', cls)}>
      {label}
    </span>
  )
}

// ─── Delete modal ─────────────────────────────────────────────────────────────

function DeleteModal({
  property, onConfirm, onCancel, isDeleting,
}: { property: Property; onConfirm(): void; onCancel(): void; isDeleting: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden">
        <div className="p-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100">
            <Trash2 className="h-6 w-6 text-red-600" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Delete property?</h3>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            <span className="font-semibold text-slate-700 block mb-1 line-clamp-2">"{property.title}"</span>
            This will permanently remove the listing and all associated data.
          </p>
        </div>
        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
          <button onClick={onCancel} className="px-4 py-3.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
          >
            {isDeleting ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
            {isDeleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Property row item ────────────────────────────────────────────────────────

function PropertyRow({
  p, isSuperAdmin, onChangeStatus, onDelete,
}: {
  p: Property
  isSuperAdmin: boolean
  onChangeStatus(id: string, s: PropertyStatus): void
  onDelete(p: Property): void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const s   = STATUS[p.status]   ?? STATUS.draft
  const t   = TYPE[p.property_type] ?? TYPE.other
  const TIcon = t.Icon

  return (
    <div className={clsx(
      'group relative flex items-stretch gap-0 rounded-2xl bg-white transition-all duration-150',
      'ring-1 ring-slate-200/80 hover:ring-slate-300 hover:shadow-md hover:shadow-slate-100',
      'hover:-translate-y-px',
    )}>
      {/* Status accent bar */}
      <div className={clsx('w-1 flex-shrink-0 rounded-l-2xl', s.bar)} />

      {/* Thumbnail */}
      <div className="flex-shrink-0 p-3 pr-0">
        {p.images?.[0] ? (
          <img
            src={p.images[0]}
            alt=""
            className="h-[72px] w-[72px] rounded-xl object-cover ring-1 ring-slate-200"
          />
        ) : (
          <div className="flex h-[72px] w-[72px] items-center justify-center rounded-xl bg-slate-100 ring-1 ring-slate-200">
            <Building2 className="h-7 w-7 text-slate-300" />
          </div>
        )}
      </div>

      {/* Main info */}
      <div className="flex flex-1 flex-col justify-center gap-1.5 min-w-0 px-4 py-3">
        <div className="flex items-start gap-2 min-w-0">
          <p className="flex-1 min-w-0 text-sm font-bold text-slate-900 leading-snug line-clamp-1 group-hover:text-blue-700 transition-colors">
            {p.title}
          </p>
          {/* Mobile status pill */}
          <span className={clsx(
            'sm:hidden flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1',
            s.pill,
          )}>
            {s.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {/* Type badge */}
          <span className={clsx(
            'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold ring-1',
            t.color,
          )}>
            <TIcon className="h-2.5 w-2.5" />
            {t.label}
          </span>
          {/* Location */}
          <span className="flex items-center gap-0.5 text-xs text-slate-400">
            <MapPin className="h-3 w-3 flex-shrink-0" />
            {p.city}, {p.state}
          </span>
          {/* Bank */}
          <span className="hidden lg:flex items-center gap-0.5 text-xs text-slate-400 max-w-[160px] truncate">
            <Landmark className="h-3 w-3 flex-shrink-0 text-slate-300" />
            {p.bank_name}
          </span>
        </div>

        {/* Mobile: auction + price */}
        <div className="flex items-center gap-2 sm:hidden">
          <span className="text-sm font-bold text-slate-900">{formatINRShort(p.reserve_price)}</span>
          <AuctionUrgency date={p.auction_date} />
        </div>
      </div>

      {/* Right-side columns (hidden on mobile) */}
      <div className="hidden sm:flex items-center gap-6 px-4 py-3">

        {/* Auction date */}
        <div className="w-32 flex-shrink-0 text-right">
          <p className="text-xs font-semibold text-slate-700">{formatDate(p.auction_date)}</p>
          <div className="mt-1 flex justify-end">
            <AuctionUrgency date={p.auction_date} />
          </div>
        </div>

        {/* Price */}
        <div className="w-28 flex-shrink-0 text-right">
          <p className="text-sm font-bold text-slate-900">{formatINRShort(p.reserve_price)}</p>
          {p.emd_amount ? (
            <p className="text-[10px] text-slate-400">EMD {formatINRShort(p.emd_amount)}</p>
          ) : null}
        </div>

        {/* Status dropdown */}
        <div className="w-28 flex-shrink-0">
          <div className="relative">
            <select
              value={p.status}
              onChange={(e) => onChangeStatus(p.property_id, e.target.value as PropertyStatus)}
              onClick={(e) => e.stopPropagation()}
              className={clsx(
                'w-full appearance-none rounded-xl border py-1.5 pl-2.5 pr-7 text-xs font-semibold',
                'focus:outline-none focus:ring-2 focus:ring-blue-400/30 cursor-pointer transition-colors',
                s.pill,
              )}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{STATUS[opt]?.label ?? opt}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 opacity-50" />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          <Link
            to={`/admin/properties/${p.property_id}`}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
            title="View details"
          >
            <Eye className="h-3.5 w-3.5" />
          </Link>
          <Link
            to={`/admin/properties/${p.property_id}/edit`}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700"
            title="Edit"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Link>
          {isSuperAdmin && (
            <button
              onClick={() => onDelete(p)}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-300 shadow-sm transition-all hover:border-red-200 hover:bg-red-50 hover:text-red-500"
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile action row */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1.5 sm:hidden">
        <Link
          to={`/admin/properties/${p.property_id}`}
          className="flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-sm"
        >
          <Eye className="h-3.5 w-3.5" />
          View
        </Link>
        <Link
          to={`/admin/properties/${p.property_id}/edit`}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm"
        >
          <Pencil className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  )
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  label, count, total, color, active, onClick,
}: {
  label: string; count: number; total: number
  color: string; active: boolean; onClick(): void
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return (
    <button
      onClick={onClick}
      className={clsx(
        'flex-1 min-w-[110px] rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5',
        active
          ? 'border-blue-300 bg-blue-600 text-white shadow-md shadow-blue-200'
          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:shadow-sm',
      )}
    >
      <p className={clsx('text-2xl font-bold', active ? 'text-white' : 'text-slate-900')}>{count}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className={clsx('text-xs font-semibold', active ? 'text-blue-100' : 'text-slate-500')}>{label}</p>
        <span className={clsx(
          'text-[10px] font-bold rounded-full px-1.5 py-0.5',
          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-400',
        )}>
          {pct}%
        </span>
      </div>
      {/* Progress bar */}
      <div className={clsx('mt-2.5 h-1 rounded-full overflow-hidden', active ? 'bg-white/20' : 'bg-slate-100')}>
        <div
          className={clsx('h-full rounded-full transition-all', active ? 'bg-white' : color)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </button>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AdminPropertiesPage() {
  const { user } = useAuthStore()
  const isSuperAdmin = user?.role === 'SUPER_ADMIN'
  const qc = useQueryClient()

  const [statusFilter, setStatusFilter] = useState<PropertyStatus | ''>('')
  const [typeFilter,   setTypeFilter]   = useState<PropertyType | ''>('')
  const [search,       setSearch]       = useState('')
  const [showFilters,  setShowFilters]  = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null)

  // ── Fetch ─────────────────────────────────────────────────────────────────

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery(
      ['admin-properties', statusFilter, typeFilter],
      async ({ pageParam }) => {
        const params: Record<string, string | number | undefined> = { limit: 50 }
        if (statusFilter) params.status = statusFilter
        if (typeFilter)   params.type   = typeFilter
        if (pageParam)    params.page_token = pageParam
        return (await api.get<ApiResponse<Property[]>>('/properties', { params })).data
      },
      { getNextPageParam: (last) => last.meta.next_page_token ?? undefined },
    )

  const allProperties = data?.pages.flatMap((p) => p.data) ?? []

  const properties = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allProperties
    return allProperties.filter((p) =>
      p.title.toLowerCase().includes(q) ||
      p.bank_name.toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q) ||
      p.state.toLowerCase().includes(q),
    )
  }, [allProperties, search])

  const counts = useMemo(() => {
    const m: Record<string, number> = {}
    allProperties.forEach((p) => { m[p.status] = (m[p.status] ?? 0) + 1 })
    return m
  }, [allProperties])

  const total = allProperties.length

  // ── Mutations ─────────────────────────────────────────────────────────────

  const { mutate: changeStatus } = useMutation(
    ({ id, status }: { id: string; status: PropertyStatus }) =>
      api.patch(`/properties/${id}/status`, { status }),
    { onSuccess: () => qc.invalidateQueries('admin-properties') },
  )

  const { mutate: deleteProperty, isLoading: isDeleting } = useMutation(
    (id: string) => api.delete(`/properties/${id}`),
    {
      onSuccess: () => {
        qc.invalidateQueries('admin-properties')
        setDeleteTarget(null)
      },
    },
  )

  const activeFilterCount = [statusFilter, typeFilter].filter(Boolean).length

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Properties</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            {isLoading
              ? 'Loading listings…'
              : `${total} total${search ? ` · ${properties.length} match` : ''}`}
          </p>
        </div>
        <Link to="/admin/properties/new" className="btn-primary flex items-center gap-2">
          <Plus className="h-4 w-4" />
          Add Property
        </Link>
      </div>

      {/* ── Stat cards ── */}
      {!isLoading && total > 0 && (
        <div className="flex flex-wrap gap-3">
          {([
            { key: 'active',   label: 'Active',   color: 'bg-emerald-500' },
            { key: 'draft',    label: 'Draft',    color: 'bg-slate-400'   },
            { key: 'expired',  label: 'Expired',  color: 'bg-red-400'     },
            { key: 'archived', label: 'Archived', color: 'bg-slate-300'   },
          ] as const).map(({ key, label, color }) => {
            const count = counts[key] ?? 0
            if (!count) return null
            return (
              <StatCard
                key={key}
                label={label}
                count={count}
                total={total}
                color={color}
                active={statusFilter === key}
                onClick={() => setStatusFilter(statusFilter === key ? '' : key)}
              />
            )
          })}
        </div>
      )}

      {/* ── Search + filter bar ── */}
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search properties…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input w-full pl-10 pr-9 text-sm"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-500"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={clsx(
            'flex flex-shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all',
            showFilters || activeFilterCount > 0
              ? 'border-blue-300 bg-blue-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
          )}
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden sm:inline">Filters</span>
          {activeFilterCount > 0 && (
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/25 text-[10px] font-bold">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* ── Expanded filter panel ── */}
      {showFilters && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-slate-50/80 p-4 ring-1 ring-slate-200">
          <div className="flex-1 min-w-[150px]">
            <label className="label">Status</label>
            <select
              className="input text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PropertyStatus | '')}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{STATUS[s]?.label ?? s}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[150px]">
            <label className="label">Property Type</label>
            <select
              className="input text-sm"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as PropertyType | '')}
            >
              <option value="">All types</option>
              {Object.entries(TYPE).map(([v, { label }]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          </div>
          {(statusFilter || typeFilter) && (
            <button
              onClick={() => { setStatusFilter(''); setTypeFilter('') }}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>
      )}

      {/* ── Column headers (desktop) ── */}
      {!isLoading && properties.length > 0 && (
        <div className="hidden sm:grid px-2" style={{ gridTemplateColumns: '1fr 9rem 7.5rem 7.5rem 6.5rem' }}>
          <p className="pl-[88px] text-[10px] font-bold uppercase tracking-widest text-slate-400">Property</p>
          <p className="text-right text-[10px] font-bold uppercase tracking-widest text-slate-400">Auction</p>
          <p className="text-right text-[10px] font-bold uppercase tracking-widest text-slate-400">Reserve Price</p>
          <p className="text-center text-[10px] font-bold uppercase tracking-widest text-slate-400">Status</p>
          <p className="text-center text-[10px] font-bold uppercase tracking-widest text-slate-400">Actions</p>
        </div>
      )}

      {/* ── Content ── */}
      {isLoading ? (
        <div className="flex items-center justify-center py-24">
          <div className="flex flex-col items-center gap-3">
            <Spinner className="h-8 w-8 text-blue-600" />
            <p className="text-sm text-slate-400">Loading properties…</p>
          </div>
        </div>
      ) : properties.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white py-20 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
            <Building2 className="h-8 w-8 text-slate-300" />
          </div>
          <p className="mt-4 text-base font-bold text-slate-800">
            {search || statusFilter || typeFilter ? 'No matching properties' : 'No properties yet'}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {search || statusFilter || typeFilter
              ? 'Try adjusting your search or filters'
              : 'Add your first property listing'}
          </p>
          {!search && !statusFilter && !typeFilter ? (
            <Link to="/admin/properties/new" className="mt-5 btn-primary">
              Add First Property
            </Link>
          ) : (
            <button
              onClick={() => { setSearch(''); setStatusFilter(''); setTypeFilter('') }}
              className="mt-4 text-sm font-semibold text-blue-600 hover:underline"
            >
              Clear all filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {properties.map((p) => (
            <PropertyRow
              key={p.property_id}
              p={p}
              isSuperAdmin={isSuperAdmin}
              onChangeStatus={(id, s) => changeStatus({ id, status: s })}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {/* Load more */}
      {hasNextPage && (
        <div className="flex justify-center pt-2">
          <button
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
            className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-600 shadow-sm transition-all hover:bg-slate-50 hover:shadow disabled:opacity-50"
          >
            {isFetchingNextPage ? <><Spinner className="h-4 w-4" /> Loading…</> : 'Load more'}
          </button>
        </div>
      )}

      {/* Delete modal */}
      {deleteTarget && (
        <DeleteModal
          property={deleteTarget}
          onConfirm={() => deleteProperty(deleteTarget.property_id)}
          onCancel={() => setDeleteTarget(null)}
          isDeleting={isDeleting}
        />
      )}
    </div>
  )
}
