import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Submission } from '@/types'
import { formatDate } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'

const STATUS_COLOR: Record<string, string> = {
  draft:    'badge-gray',
  pending:  'badge-yellow',
  approved: 'badge-green',
  rejected: 'badge-red',
}

export default function BrokerSubmissionsPage() {
  const qc = useQueryClient()

  const { data, isLoading } = useQuery('my-submissions', async () => {
    const res = await api.get<ApiResponse<Submission[]>>('/submissions')
    return res.data.data
  })

  const { mutate: withdraw } = useMutation(
    async (id: string) => { await api.delete(`/submissions/${id}`) },
    { onSuccess: () => qc.invalidateQueries('my-submissions') },
  )

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title">My Submissions</h1>
          <p className="page-subtitle mt-1">Properties you've submitted for admin review.</p>
        </div>
        <Link to="/broker/submit" className="btn-primary">+ Submit Property</Link>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          title="No submissions yet"
          description="Submit a bank auction property and our team will review and publish it."
          action={<Link to="/broker/submit" className="btn-primary">Submit your first property</Link>}
        />
      ) : (
        <div className="space-y-4">
          {data!.map((s) => (
            <div key={s.submission_id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-gray-900">
                      {(s.raw_property_data as { title?: string }).title ?? 'Untitled submission'}
                    </p>
                    <span className={`badge ${STATUS_COLOR[s.status] ?? 'badge-gray'}`}>{s.status}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Submitted {formatDate(s.created_at)}
                    {s.updated_at !== s.created_at && ` · Updated ${formatDate(s.updated_at)}`}
                  </p>
                  {s.admin_notes && (
                    <div className="mt-2 bg-yellow-50 border border-yellow-100 rounded p-2 text-xs text-yellow-800">
                      <span className="font-medium">Admin note: </span>{s.admin_notes}
                    </div>
                  )}
                  {s.linked_property_id && (
                    <Link
                      to={`/properties/${s.linked_property_id}`}
                      className="mt-2 inline-block text-xs text-primary hover:underline"
                    >
                      View published listing →
                    </Link>
                  )}
                </div>
                {s.status === 'pending' || s.status === 'draft' ? (
                  <div className="flex items-center gap-2">
                    <Link to={`/broker/submit?edit=${s.submission_id}`} className="btn-secondary text-xs">
                      Edit
                    </Link>
                    <button
                      onClick={() => {
                        if (confirm('Withdraw this submission?')) withdraw(s.submission_id)
                      }}
                      className="text-xs text-red-500 hover:text-red-700"
                    >
                      Withdraw
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
