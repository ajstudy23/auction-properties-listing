import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyStatus } from '@/types'
import { formatINRShort, formatDate } from '@/lib/utils'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import { Plus, Pencil, Building2 } from 'lucide-react'

const STATUS_OPTIONS: PropertyStatus[] = ['draft', 'pending', 'active', 'archived', 'expired']

const STATUS_BADGE: Record<string, 'green' | 'yellow' | 'red' | 'gray' | 'blue'> = {
  active: 'green', pending: 'yellow', draft: 'gray', archived: 'gray', expired: 'red',
}

const STATUS_LABELS: Record<string, string> = {
  active: 'Active', pending: 'Pending', draft: 'Draft', archived: 'Archived', expired: 'Expired',
}

export default function AdminPropertiesPage() {
  const [statusFilter, setStatusFilter] = useState<PropertyStatus | ''>('')
  const qc = useQueryClient()

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery(
    ['admin-properties', statusFilter],
    async ({ pageParam }) => {
      const params: Record<string, string | number | undefined> = { limit: 30 }
      if (statusFilter) params.status = statusFilter
      if (pageParam)    params.page_token = pageParam
      const res = await api.get<ApiResponse<Property[]>>('/properties', { params })
      return res.data
    },
    { getNextPageParam: (last) => last.meta.next_page_token ?? undefined },
  )

  const properties = data?.pages.flatMap((p) => p.data) ?? []

  const { mutate: changeStatus } = useMutation(
    async ({ id, status }: { id: string; status: PropertyStatus }) => {
      await api.patch(`/properties/${id}/status`, { status })
    },
    { onSuccess: () => qc.invalidateQueries('admin-properties') },
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Properties</h1>
          <p className="mt-1 text-sm text-slate-500">
            {properties.length > 0 ? `${properties.length} listings` : 'Manage all property listings'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            className="input w-auto min-w-[140px] text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PropertyStatus | '')}
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
          <Link to="/admin/properties/new" className="btn-primary flex items-center gap-2">
            <Plus className="h-4 w-4" />
            <span>New Property</span>
          </Link>
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : properties.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 py-16 text-center">
          <Building2 className="mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">No properties found</p>
          <Link to="/admin/properties/new" className="mt-3 btn-primary text-sm">
            Add first listing
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-100">
          {/* Desktop table */}
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Property</th>
                  <th className="hidden px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 md:table-cell">Bank</th>
                  <th className="hidden px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 lg:table-cell">Auction Date</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Price</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Status</th>
                  <th className="px-5 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {properties.map((p) => (
                  <tr key={p.property_id} className="group transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        {p.images?.[0] ? (
                          <img src={p.images[0]} alt="" className="h-10 w-10 rounded-lg object-cover flex-shrink-0" />
                        ) : (
                          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
                            <Building2 className="h-5 w-5 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 line-clamp-1">{p.title}</p>
                          <p className="text-xs text-slate-400">{p.city}, {p.state}</p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-5 py-4 text-sm text-slate-600 md:table-cell">{p.bank_name}</td>
                    <td className="hidden px-5 py-4 text-sm text-slate-600 lg:table-cell">{formatDate(p.auction_date)}</td>
                    <td className="px-5 py-4 text-right text-sm font-semibold text-slate-900">
                      {formatINRShort(p.reserve_price)}
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={STATUS_BADGE[p.status] ?? 'gray'}>{STATUS_LABELS[p.status] ?? p.status}</Badge>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <select
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
                          value={p.status}
                          onChange={(e) => changeStatus({ id: p.property_id, status: e.target.value as PropertyStatus })}
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                          ))}
                        </select>
                        <Link
                          to={`/admin/properties/${p.property_id}/edit`}
                          className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-blue-600"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 sm:hidden">
            {properties.map((p) => (
              <div key={p.property_id} className="p-4">
                <div className="flex items-start gap-3">
                  {p.images?.[0] ? (
                    <img src={p.images[0]} alt="" className="h-12 w-12 rounded-lg object-cover flex-shrink-0" />
                  ) : (
                    <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100">
                      <Building2 className="h-6 w-6 text-slate-400" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-1">{p.title}</p>
                      <Badge variant={STATUS_BADGE[p.status] ?? 'gray'}>{STATUS_LABELS[p.status] ?? p.status}</Badge>
                    </div>
                    <p className="text-xs text-slate-500">{p.bank_name} · {p.city}</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">{formatINRShort(p.reserve_price)}</p>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <select
                    className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                    value={p.status}
                    onChange={(e) => changeStatus({ id: p.property_id, status: e.target.value as PropertyStatus })}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                  <Link
                    to={`/admin/properties/${p.property_id}/edit`}
                    className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center">
          <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="btn-secondary">
            {isFetchingNextPage ? <Spinner /> : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}
