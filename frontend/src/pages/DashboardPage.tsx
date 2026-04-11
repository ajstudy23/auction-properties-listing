import { Link } from 'react-router-dom'
import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, Enquiry } from '@/types'
import { useAuthStore } from '@/store/authStore'
import { formatINRShort, formatDate, relativeAuctionDate } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'

export default function DashboardPage() {
  const { user } = useAuthStore()

  const { data: saved, isLoading: savedLoading } = useQuery('saved-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
    return res.data.data
  })

  const { data: enquiries, isLoading: enquiriesLoading } = useQuery('my-enquiries', async () => {
    const res = await api.get<ApiResponse<Enquiry[]>>('/users/me/enquiries')
    return res.data.data
  })

  const upcoming = (saved ?? [])
    .filter((p) => new Date(p.auction_date) >= new Date())
    .sort((a, b) => a.auction_date.localeCompare(b.auction_date))
    .slice(0, 3)

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Welcome */}
      <div className="page-header">
        <h1 className="page-title">Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}!</h1>
        <p className="page-subtitle">Here's what's happening with your properties.</p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Saved Properties', value: saved?.length ?? '—', to: '/saved' },
          { label: 'Upcoming Auctions', value: upcoming.length, to: '/saved' },
          { label: 'My Enquiries',  value: enquiries?.length ?? '—', to: '/enquiries' },
          { label: 'Active Alerts', value: '—', to: '/alerts' },
        ].map(({ label, value, to }) => (
          <Link key={label} to={to} className="card p-5 hover:shadow-md transition-shadow text-center">
            <p className="text-2xl font-bold text-primary">{value}</p>
            <p className="text-xs text-gray-500 mt-1">{label}</p>
          </Link>
        ))}
      </div>

      {/* Upcoming auctions */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">Upcoming Auctions (Saved)</h2>
          <Link to="/saved" className="text-sm text-primary hover:underline">View all</Link>
        </div>
        {savedLoading ? (
          <div className="flex justify-center py-8"><Spinner /></div>
        ) : upcoming.length === 0 ? (
          <div className="card p-6 text-center text-sm text-gray-500">
            No upcoming auctions.{' '}
            <Link to="/properties" className="text-primary hover:underline">Browse properties</Link>
          </div>
        ) : (
          <div className="space-y-3">
            {upcoming.map((p) => (
              <Link key={p.property_id} to={`/properties/${p.property_id}`}
                className="card p-4 flex items-center justify-between gap-4 hover:shadow-md transition-shadow">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{p.title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{p.bank_name} · {p.city}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-bold text-gray-900">{formatINRShort(p.reserve_price)}</p>
                  <p className="text-xs text-primary mt-0.5">{relativeAuctionDate(p.auction_date)}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent enquiries */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">Recent Enquiries</h2>
          <Link to="/enquiries" className="text-sm text-primary hover:underline">View all</Link>
        </div>
        {enquiriesLoading ? (
          <div className="flex justify-center py-8"><Spinner /></div>
        ) : (enquiries ?? []).length === 0 ? (
          <div className="card p-6 text-center text-sm text-gray-500">
            No enquiries yet.{' '}
            <Link to="/properties" className="text-primary hover:underline">Find a property to enquire about</Link>
          </div>
        ) : (
          <div className="space-y-2">
            {(enquiries ?? []).slice(0, 3).map((e) => (
              <div key={e.enquiry_id} className="card p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-gray-400">{formatDate(e.created_at)}</p>
                  <span className={`badge ${
                    e.status === 'responded' ? 'badge-green' :
                    e.status === 'read'      ? 'badge-blue'  :
                    e.status === 'closed'    ? 'badge-gray'  : 'badge-yellow'
                  }`}>{e.status}</span>
                </div>
                <p className="text-sm text-gray-700 mt-1 line-clamp-2">{e.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
