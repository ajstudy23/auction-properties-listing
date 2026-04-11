import { useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, UserProfile, UserRole } from '@/types'
import { formatDate } from '@/lib/utils'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import { useAuthStore } from '@/store/authStore'
import { Users, Search, ShieldCheck, ShieldOff } from 'lucide-react'

const ROLES: UserRole[] = ['RETAIL_BUYER', 'BROKER', 'INVESTOR', 'ADMIN', 'SUPER_ADMIN']

const ROLE_BADGE: Record<string, 'green' | 'yellow' | 'red' | 'gray' | 'blue'> = {
  SUPER_ADMIN:  'red',
  ADMIN:        'yellow',
  BROKER:       'blue',
  INVESTOR:     'green',
  RETAIL_BUYER: 'gray',
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin', ADMIN: 'Admin', BROKER: 'Broker',
  INVESTOR: 'Investor', RETAIL_BUYER: 'Buyer',
}

function initials(u: UserProfile) {
  if (u.full_name?.trim()) {
    return u.full_name.trim().split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2)
  }
  return u.email[0].toUpperCase()
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuthStore()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery(
    'admin-users',
    async ({ pageParam }) => {
      const params: Record<string, string | undefined> = { limit: '30' }
      if (pageParam) params.page_token = pageParam
      const res = await api.get<ApiResponse<UserProfile[]>>('/users', { params })
      return res.data
    },
    { getNextPageParam: (last) => last.meta.next_page_token ?? undefined },
  )

  const allUsers = data?.pages.flatMap((p) => p.data) ?? []
  const users = search
    ? allUsers.filter(
        (u) =>
          u.email.toLowerCase().includes(search.toLowerCase()) ||
          (u.full_name ?? '').toLowerCase().includes(search.toLowerCase()),
      )
    : allUsers

  const { mutate: changeRole } = useMutation(
    async ({ id, role }: { id: string; role: UserRole }) => {
      await api.patch(`/users/${id}/role`, { role })
    },
    { onSuccess: () => qc.invalidateQueries('admin-users') },
  )

  const { mutate: toggleStatus } = useMutation(
    async ({ id, active }: { id: string; active: boolean }) => {
      await api.patch(`/users/${id}/status`, { is_active: active })
    },
    { onSuccess: () => qc.invalidateQueries('admin-users') },
  )

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Users</h1>
          <p className="mt-1 text-sm text-slate-500">{allUsers.length} registered users</p>
        </div>
        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : users.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 py-16 text-center">
          <Users className="mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm text-slate-500">{search ? 'No users match your search.' : 'No users yet.'}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-100">
          {/* Desktop table */}
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">User</th>
                  <th className="hidden px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 md:table-cell">Joined</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Role</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Status</th>
                  {isSuperAdmin && <th className="px-5 py-3.5" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {users.map((u) => (
                  <tr key={u.user_id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                          {initials(u)}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{u.full_name || <span className="text-slate-400 font-normal italic">No name</span>}</p>
                          <p className="text-xs text-slate-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-5 py-4 text-sm text-slate-500 md:table-cell">
                      {formatDate(u.created_at)}
                    </td>
                    <td className="px-5 py-4">
                      {isSuperAdmin && u.role !== 'SUPER_ADMIN' ? (
                        <select
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
                          value={u.role}
                          onChange={(e) => changeRole({ id: u.user_id, role: e.target.value as UserRole })}
                        >
                          {ROLES.filter((r) => r !== 'SUPER_ADMIN').map((r) => (
                            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                          ))}
                        </select>
                      ) : (
                        <Badge variant={ROLE_BADGE[u.role] ?? 'gray'}>
                          {ROLE_LABELS[u.role] ?? u.role}
                        </Badge>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={u.is_active ? 'green' : 'gray'}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    {isSuperAdmin && (
                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => toggleStatus({ id: u.user_id, active: !u.is_active })}
                          disabled={u.role === 'SUPER_ADMIN'}
                          title={u.is_active ? 'Deactivate user' : 'Activate user'}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                        >
                          {u.is_active
                            ? <ShieldOff className="h-4 w-4" />
                            : <ShieldCheck className="h-4 w-4 text-green-600" />}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 sm:hidden">
            {users.map((u) => (
              <div key={u.user_id} className="p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
                    {initials(u)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{u.full_name || u.email}</p>
                        {u.full_name && <p className="text-xs text-slate-400">{u.email}</p>}
                      </div>
                      <Badge variant={u.is_active ? 'green' : 'gray'}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <Badge variant={ROLE_BADGE[u.role] ?? 'gray'}>{ROLE_LABELS[u.role] ?? u.role}</Badge>
                      <span className="text-xs text-slate-400">{formatDate(u.created_at)}</span>
                    </div>
                  </div>
                </div>
                {isSuperAdmin && u.role !== 'SUPER_ADMIN' && (
                  <div className="mt-3 flex gap-2">
                    <select
                      className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                      value={u.role}
                      onChange={(e) => changeRole({ id: u.user_id, role: e.target.value as UserRole })}
                    >
                      {ROLES.filter((r) => r !== 'SUPER_ADMIN').map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => toggleStatus({ id: u.user_id, active: !u.is_active })}
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                )}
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
