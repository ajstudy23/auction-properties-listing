import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Enquiry } from '@/types'
import { formatDate } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { Link } from 'react-router-dom'

const STATUS_COLOR: Record<string, string> = {
  new:       'badge-yellow',
  read:      'badge-blue',
  responded: 'badge-green',
  closed:    'badge-gray',
}

export default function EnquiriesPage() {
  const { data, isLoading } = useQuery('my-enquiries', async () => {
    const res = await api.get<ApiResponse<Enquiry[]>>('/users/me/enquiries')
    return res.data.data
  })

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="page-header">
        <h1 className="page-title">My Enquiries</h1>
        <p className="page-subtitle">Track enquiries you've sent about properties.</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          title="No enquiries yet"
          description="When you send an enquiry about a property, it will appear here."
          action={<Link to="/properties" className="btn-primary">Browse Properties</Link>}
        />
      ) : (
        <div className="space-y-4">
          {data!.map((e) => (
            <div key={e.enquiry_id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <Link
                    to={`/properties/${e.property_id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    View Property →
                  </Link>
                  <p className="text-sm text-gray-700 mt-2 whitespace-pre-line">{e.message}</p>
                  {e.admin_notes && (
                    <div className="mt-3 bg-blue-50 border border-blue-100 rounded-lg p-3">
                      <p className="text-xs font-medium text-blue-800 mb-1">Response from team:</p>
                      <p className="text-sm text-blue-900">{e.admin_notes}</p>
                    </div>
                  )}
                </div>
                <div className="flex-shrink-0 text-right">
                  <span className={`badge ${STATUS_COLOR[e.status] ?? 'badge-gray'}`}>{e.status}</span>
                  <p className="text-xs text-gray-400 mt-1">{formatDate(e.created_at)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
