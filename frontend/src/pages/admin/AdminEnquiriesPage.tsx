import { useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Enquiry, EnquiryStatus } from '@/types'
import { formatDate } from '@/lib/utils'
import Badge from '@/components/ui/Badge'
import Spinner from '@/components/ui/Spinner'
import { MessageSquare, Send, User, Mail, Phone } from 'lucide-react'

const STATUS_BADGE: Record<string, 'green' | 'yellow' | 'red' | 'gray' | 'blue'> = {
  new: 'yellow', read: 'blue', responded: 'green', closed: 'gray',
}
const STATUS_LABELS: Record<string, string> = {
  new: 'New', read: 'Read', responded: 'Responded', closed: 'Closed',
}

export default function AdminEnquiriesPage() {
  const [statusFilter, setStatusFilter] = useState<EnquiryStatus | ''>('new')
  const [replies, setReplies] = useState<Record<string, string>>({})
  const qc = useQueryClient()

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery(
    ['admin-enquiries', statusFilter],
    async ({ pageParam }) => {
      const params: Record<string, string | undefined> = {}
      if (statusFilter) params.status = statusFilter
      if (pageParam)    params.page_token = pageParam
      const res = await api.get<ApiResponse<Enquiry[]>>('/admin/enquiries', { params })
      return res.data
    },
    { getNextPageParam: (last) => last.meta.next_page_token ?? undefined },
  )

  const enquiries = data?.pages.flatMap((p) => p.data) ?? []

  const { mutate: updateStatus } = useMutation(
    async ({ id, status }: { id: string; status: EnquiryStatus }) => {
      await api.patch(`/enquiries/${id}/status`, { status })
    },
    { onSuccess: () => qc.invalidateQueries('admin-enquiries') },
  )

  const { mutate: sendReply, isLoading: sending } = useMutation(
    async ({ id, message }: { id: string; message: string }) => {
      if (!message.trim()) throw new Error('Enter a reply message')
      await api.post(`/enquiries/${id}/reply`, { message })
    },
    {
      onSuccess: (_, { id }) => {
        qc.invalidateQueries('admin-enquiries')
        setReplies((r) => ({ ...r, [id]: '' }))
      },
    },
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Enquiries</h1>
          <p className="mt-1 text-sm text-slate-500">Manage and respond to user enquiries</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {(['', 'new', 'read', 'responded', 'closed'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s as EnquiryStatus | '')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                statusFilter === s
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {s === '' ? 'All' : STATUS_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : enquiries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 py-16 text-center">
          <MessageSquare className="mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">
            No {statusFilter ? STATUS_LABELS[statusFilter].toLowerCase() : ''} enquiries
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {enquiries.map((e) => (
            <div key={e.enquiry_id} className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-100">
              <div className="p-5">
                {/* Top: badge + meta + status control */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Badge variant={STATUS_BADGE[e.status] ?? 'gray'}>{STATUS_LABELS[e.status]}</Badge>
                    <span className="text-xs text-slate-400">
                      {formatDate(e.created_at)} · Property: <span className="font-mono">{e.property_id.slice(0, 10)}…</span>
                    </span>
                  </div>
                  <select
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
                    value={e.status}
                    onChange={(ev) => updateStatus({ id: e.enquiry_id, status: ev.target.value as EnquiryStatus })}
                  >
                    {(['new','read','responded','closed'] as const).map((s) => (
                      <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                </div>

                {/* User contact info */}
                <div className="mt-3 flex flex-wrap gap-4 rounded-lg bg-blue-50 px-4 py-3 text-xs text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-blue-400 flex-shrink-0" />
                    <span className="font-medium">{e.user_name || 'Unknown user'}</span>
                  </span>
                  {e.user_email && (
                    <a href={`mailto:${e.user_email}`} className="flex items-center gap-1.5 hover:text-blue-700">
                      <Mail className="h-3.5 w-3.5 text-blue-400 flex-shrink-0" />
                      {e.user_email}
                    </a>
                  )}
                  {e.user_phone && (
                    <a href={`tel:${e.user_phone}`} className="flex items-center gap-1.5 hover:text-blue-700">
                      <Phone className="h-3.5 w-3.5 text-blue-400 flex-shrink-0" />
                      {e.user_phone}
                    </a>
                  )}
                  {!e.user_email && !e.user_phone && (
                    <span className="text-slate-400 italic">No contact details on file</span>
                  )}
                </div>

                {/* Message body */}
                <div className="mt-3 rounded-lg bg-slate-50 px-4 py-3">
                  <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">{e.message}</p>
                </div>
              </div>

              {/* Reply area */}
              {e.status !== 'responded' && e.status !== 'closed' && (
                <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 space-y-3">
                  <textarea
                    className="input text-sm resize-none"
                    placeholder="Write a reply to send via email…"
                    rows={3}
                    value={replies[e.enquiry_id] ?? ''}
                    onChange={(ev) => setReplies((r) => ({ ...r, [e.enquiry_id]: ev.target.value }))}
                  />
                  <button
                    onClick={() => sendReply({ id: e.enquiry_id, message: replies[e.enquiry_id] ?? '' })}
                    disabled={sending || !replies[e.enquiry_id]?.trim()}
                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Send Reply
                  </button>
                </div>
              )}
            </div>
          ))}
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
