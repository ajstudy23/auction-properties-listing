import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient, useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Enquiry, EnquiryStatus } from '@/types'
import { formatDate } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import clsx from 'clsx'
import {
  MessageSquare, Send, Mail, Phone, Building2,
  CheckCheck, X, Clock, MailCheck, Archive,
  ChevronDown, ChevronUp, ExternalLink, Reply,
  AlertCircle, Inbox,
} from 'lucide-react'

// ─── Status config ────────────────────────────────────────────────────────────

type Tab = EnquiryStatus | ''

const STATUSES: { key: EnquiryStatus; label: string; bar: string; pill: string; Icon: React.ElementType }[] = [
  { key: 'new',       label: 'New',       bar: 'bg-amber-400',   pill: 'bg-amber-50  text-amber-700  ring-amber-200',  Icon: AlertCircle },
  { key: 'read',      label: 'Read',      bar: 'bg-blue-400',    pill: 'bg-blue-50   text-blue-700   ring-blue-200',   Icon: MailCheck   },
  { key: 'responded', label: 'Responded', bar: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200', Icon: CheckCheck },
  { key: 'closed',    label: 'Closed',    bar: 'bg-slate-400',   pill: 'bg-slate-100 text-slate-500  ring-slate-200',  Icon: Archive     },
]

const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.key, s]))

// ─── Utility ──────────────────────────────────────────────────────────────────

function getInitials(name?: string, email?: string) {
  if (name?.trim()) return name.trim().split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2)
  return (email?.[0] ?? '?').toUpperCase()
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1)   return 'Just now'
  if (mins < 60)  return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)   return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7)   return `${days}d ago`
  return formatDate(iso)
}

// ─── Status counts (parallel queries) ────────────────────────────────────────

function useStatusCounts() {
  const queries = STATUSES.map(({ key }) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useQuery(
      ['enquiry-count', key],
      async () => {
        const res = await api.get<ApiResponse<Enquiry[]>>('/admin/enquiries', {
          params: { status: key, limit: 1 },
        })
        return res.data.meta.total_count ?? 0
      },
      { staleTime: 30_000 },
    )
  )
  return Object.fromEntries(STATUSES.map(({ key }, i) => [key, queries[i].data ?? null]))
}

// ─── Enquiry card ─────────────────────────────────────────────────────────────

function EnquiryCard({
  e,
  onStatusChange,
  onReply,
  isSending,
}: {
  e: Enquiry
  onStatusChange(id: string, status: EnquiryStatus): void
  onReply(id: string, msg: string): Promise<void>
  isSending: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [showReply, setShowReply] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const sm = STATUS_MAP[e.status] ?? STATUS_MAP.new
  const initials = getInitials(e.user_name, e.user_email)

  // Auto-focus textarea when reply opens
  useEffect(() => {
    if (showReply) textareaRef.current?.focus()
  }, [showReply])

  const canReply   = e.status !== 'closed'
  const isNew      = e.status === 'new'
  const isResponded = e.status === 'responded'
  const isClosed   = e.status === 'closed'

  const handleSend = async () => {
    if (!replyText.trim()) return
    try {
      await onReply(e.enquiry_id, replyText)
      setReplyText('')
      setShowReply(false)
    } catch {
      // keep box open so admin can retry
    }
  }

  return (
    <div className={clsx(
      'group relative flex items-stretch gap-0 rounded-2xl bg-white',
      'ring-1 ring-slate-200/80 transition-all duration-150',
      'hover:ring-slate-300 hover:shadow-md hover:shadow-slate-100',
      isNew && 'ring-amber-200/70',
    )}>
      {/* Status accent bar */}
      <div className={clsx('w-1 flex-shrink-0 rounded-l-2xl', sm.bar)} />

      {/* Content */}
      <div className="flex-1 min-w-0 px-4 py-4 sm:px-5">

        {/* ── Top row ── */}
        <div className="flex flex-wrap items-start justify-between gap-2">

          {/* Left: avatar + name + contact */}
          <div className="flex items-center gap-3 min-w-0">
            <div className={clsx(
              'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm',
              isNew      ? 'bg-amber-500' :
              isResponded ? 'bg-emerald-500' :
              isClosed   ? 'bg-slate-400' :
                           'bg-blue-500',
            )}>
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 leading-tight">
                {e.user_name || 'Unknown user'}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                {e.user_email && (
                  <a
                    href={`mailto:${e.user_email}`}
                    className="flex items-center gap-1 text-xs text-slate-400 hover:text-blue-600 transition-colors"
                  >
                    <Mail className="h-3 w-3" />
                    {e.user_email}
                  </a>
                )}
                {e.user_phone && (
                  <a
                    href={`tel:${e.user_phone}`}
                    className="flex items-center gap-1 text-xs text-slate-400 hover:text-blue-600 transition-colors"
                  >
                    <Phone className="h-3 w-3" />
                    {e.user_phone}
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Right: status + time */}
          <div className="flex flex-shrink-0 items-center gap-2">
            <span className={clsx('rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1', sm.pill)}>
              {sm.label}
            </span>
            <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
              {timeAgo(e.created_at)}
            </span>
          </div>
        </div>

        {/* ── Property badge ── */}
        <div className="mt-3">
          <Link
            to={`/admin/properties/${e.property_id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
          >
            <Building2 className="h-3 w-3" />
            View Property
            <ExternalLink className="h-2.5 w-2.5 opacity-50" />
          </Link>
        </div>

        {/* ── Message bubble ── */}
        <div className="mt-3">
          <div
            className={clsx(
              'relative rounded-2xl rounded-tl-sm bg-slate-50 px-4 py-3 ring-1 ring-slate-100',
              !expanded && 'cursor-pointer hover:bg-slate-100/70 transition-colors',
            )}
            onClick={() => !expanded && setExpanded(true)}
          >
            <p className={clsx(
              'text-sm leading-relaxed text-slate-700 whitespace-pre-line',
              !expanded && 'line-clamp-3',
            )}>
              {e.message}
            </p>
            {!expanded && e.message.length > 200 && (
              <button
                onClick={(ev) => { ev.stopPropagation(); setExpanded(true) }}
                className="mt-1 flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
              >
                Read more <ChevronDown className="h-3 w-3" />
              </button>
            )}
            {expanded && e.message.length > 200 && (
              <button
                onClick={(ev) => { ev.stopPropagation(); setExpanded(false) }}
                className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-400 hover:underline"
              >
                Collapse <ChevronUp className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* ── Admin reply bubble (if responded) ── */}
        {e.admin_notes && (
          <div className="mt-3 flex justify-end">
            <div className="max-w-[90%] rounded-2xl rounded-tr-sm bg-blue-600 px-4 py-3 shadow-sm shadow-blue-200">
              <div className="mb-1.5 flex items-center gap-1.5">
                <Reply className="h-3 w-3 text-blue-200" />
                <span className="text-[10px] font-bold uppercase tracking-wide text-blue-200">Admin Reply</span>
              </div>
              <p className="text-sm leading-relaxed text-white whitespace-pre-line">{e.admin_notes}</p>
            </div>
          </div>
        )}

        {/* ── Action area ── */}
        {!isClosed && (
          <div className="mt-3 flex flex-wrap items-center gap-2">

            {/* Quick status actions */}
            {isNew && (
              <button
                onClick={() => onStatusChange(e.enquiry_id, 'read')}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm transition-all hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
              >
                <MailCheck className="h-3.5 w-3.5" />
                Mark as Read
              </button>
            )}

            {canReply && (
              <button
                onClick={() => setShowReply(!showReply)}
                className={clsx(
                  'flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-sm transition-all',
                  showReply
                    ? 'border-blue-300 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700',
                )}
              >
                <Reply className="h-3.5 w-3.5" />
                {isResponded ? 'Reply Again' : 'Reply'}
              </button>
            )}

            {!isClosed && (
              <button
                onClick={() => onStatusChange(e.enquiry_id, 'closed')}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-400 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            )}
          </div>
        )}

        {/* Closed label */}
        {isClosed && !e.admin_notes && (
          <p className="mt-2 text-xs text-slate-400 italic">This enquiry has been closed.</p>
        )}

        {/* ── Reply textarea ── */}
        {showReply && (
          <div className="mt-3 space-y-2">
            <div className="relative">
              <textarea
                ref={textareaRef}
                rows={3}
                className="input w-full resize-none text-sm pr-12"
                placeholder="Type your reply — it will be sent to the user via email…"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) handleSend()
                }}
              />
              <span className="absolute bottom-2 right-3 text-[10px] text-slate-300">
                ⌘↵
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSend}
                disabled={isSending || !replyText.trim()}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-blue-700 disabled:opacity-50 active:scale-[0.98]"
              >
                {isSending ? <Spinner className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                {isSending ? 'Sending…' : 'Send Reply'}
              </button>
              <button
                onClick={() => { setShowReply(false); setReplyText('') }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50"
              >
                Cancel
              </button>
              <span className="text-[10px] text-slate-300">Reply is sent via email to the user</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AdminEnquiriesPage() {
  const [tab, setTab] = useState<Tab>('new')
  const [sendingId, setSendingId] = useState<string | null>(null)
  const qc = useQueryClient()

  const counts = useStatusCounts()

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery(
      ['admin-enquiries', tab],
      async ({ pageParam }) => {
        const params: Record<string, string | undefined> = {}
        if (tab)      params.status     = tab
        if (pageParam) params.page_token = pageParam
        const res = await api.get<ApiResponse<Enquiry[]>>('/admin/enquiries', { params })
        return res.data
      },
      { getNextPageParam: (last) => last.meta.next_page_token ?? undefined },
    )

  const enquiries = data?.pages.flatMap((p) => p.data) ?? []

  const { mutate: updateStatus } = useMutation(
    ({ id, status }: { id: string; status: EnquiryStatus }) =>
      api.patch(`/enquiries/${id}/status`, { status }),
    {
      onSuccess: () => {
        qc.invalidateQueries('admin-enquiries')
        qc.invalidateQueries('enquiry-count')
      },
    },
  )

  const { mutateAsync: sendReply } = useMutation(
    async ({ id, message }: { id: string; message: string }) => {
      setSendingId(id)
      await api.post(`/enquiries/${id}/reply`, { message })
    },
    {
      onSuccess: () => {
        qc.invalidateQueries('admin-enquiries')
        qc.invalidateQueries('enquiry-count')
        setSendingId(null)
      },
      onError: () => setSendingId(null),
    },
  )

  const totalNew = counts.new

  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Enquiries</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Respond to user messages about listed properties
            {totalNew != null && totalNew > 0 && (
              <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                {totalNew} new
              </span>
            )}
          </p>
        </div>
      </div>

      {/* ── Status tabs ── */}
      <div className="flex gap-1.5 rounded-2xl bg-slate-100/80 p-1.5">
        {/* All tab */}
        <button
          onClick={() => setTab('')}
          className={clsx(
            'flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all',
            tab === ''
              ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/60'
              : 'text-slate-500 hover:text-slate-700',
          )}
        >
          <Inbox className="h-3.5 w-3.5" />
          All
        </button>

        {STATUSES.map(({ key, label, Icon, pill }) => {
          const count = counts[key]
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={clsx(
                'flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all',
                tab === key
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/60'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {count != null && count > 0 && (
                <span className={clsx(
                  'rounded-full px-1.5 py-0.5 text-[9px] font-bold ring-1',
                  tab === key ? pill : 'bg-slate-200 text-slate-500 ring-slate-300',
                )}>
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* ── Content ── */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Spinner className="h-8 w-8 text-blue-600" />
          <p className="text-sm text-slate-400">Loading enquiries…</p>
        </div>
      ) : enquiries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white py-20 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
            <MessageSquare className="h-8 w-8 text-slate-300" />
          </div>
          <p className="mt-4 text-base font-bold text-slate-800">
            No {tab ? `${STATUS_MAP[tab]?.label.toLowerCase()} ` : ''}enquiries
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {tab === 'new' ? 'All caught up — no new messages' : 'Nothing here yet'}
          </p>
          {tab !== '' && (
            <button
              onClick={() => setTab('')}
              className="mt-4 text-sm font-semibold text-blue-600 hover:underline"
            >
              View all enquiries
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {enquiries.map((e) => (
            <EnquiryCard
              key={e.enquiry_id}
              e={e}
              onStatusChange={(id, status) => updateStatus({ id, status })}
              onReply={(id, msg) => sendReply({ id, message: msg }) as Promise<void>}
              isSending={sendingId === e.enquiry_id}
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
            {isFetchingNextPage
              ? <><Spinner className="h-4 w-4" /> Loading…</>
              : <>Load more enquiries</>}
          </button>
        </div>
      )}
    </div>
  )
}
