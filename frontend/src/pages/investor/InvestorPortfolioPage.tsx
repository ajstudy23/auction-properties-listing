import { useQuery } from 'react-query'
import { Link } from 'react-router-dom'
import api from '@/lib/api'
import type { ApiResponse, Property } from '@/types'
import PropertyCard from '@/components/properties/PropertyCard'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { formatINRShort } from '@/lib/utils'

export default function InvestorPortfolioPage() {
  const { data: saved, isLoading } = useQuery('saved-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
    return res.data.data
  })

  const properties = saved ?? []
  const totalValue = properties.reduce((sum, p) => sum + p.reserve_price, 0)
  const upcoming   = properties.filter((p) => new Date(p.auction_date) >= new Date())
  const byType     = properties.reduce<Record<string, number>>((acc, p) => {
    acc[p.property_type] = (acc[p.property_type] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="page-header">
        <h1 className="page-title">Portfolio</h1>
        <p className="page-subtitle">Track and analyse saved auction properties.</p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Tracked Properties', value: properties.length },
          { label: 'Upcoming Auctions',  value: upcoming.length  },
          { label: 'Total Reserve Value', value: formatINRShort(totalValue) },
          { label: 'Property Types',     value: Object.keys(byType).length },
        ].map(({ label, value }) => (
          <div key={label} className="card p-5 text-center">
            <p className="text-2xl font-bold text-primary">{value}</p>
            <p className="text-xs text-gray-500 mt-1">{label}</p>
          </div>
        ))}
      </div>

      {/* By type breakdown */}
      {Object.keys(byType).length > 0 && (
        <div className="card p-5 mb-8">
          <h2 className="text-sm font-semibold text-gray-900 mb-3">By Property Type</h2>
          <div className="flex flex-wrap gap-3">
            {Object.entries(byType).map(([type, count]) => (
              <div key={type} className="flex items-center gap-2">
                <span className="badge badge-blue capitalize">{type}</span>
                <span className="text-xs text-gray-500">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Property grid */}
      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : properties.length === 0 ? (
        <EmptyState
          title="No properties tracked"
          description="Save properties while browsing to track them in your portfolio."
          action={<Link to="/properties" className="btn-primary">Browse Auctions</Link>}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {properties.map((p) => (
            <PropertyCard key={p.property_id} property={p} isSaved />
          ))}
        </div>
      )}
    </div>
  )
}
