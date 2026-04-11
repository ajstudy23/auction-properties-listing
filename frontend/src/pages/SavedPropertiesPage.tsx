import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property } from '@/types'
import PropertyCard from '@/components/properties/PropertyCard'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { Link } from 'react-router-dom'

export default function SavedPropertiesPage() {
  const { data, isLoading } = useQuery('saved-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
    return res.data.data
  })

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="page-header">
        <h1 className="page-title">Saved Properties</h1>
        <p className="page-subtitle">Properties you've bookmarked for later.</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          title="No saved properties"
          description="Save properties while browsing to track upcoming auctions and get back to them quickly."
          action={<Link to="/properties" className="btn-primary">Browse Properties</Link>}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {data!.map((p) => (
            <PropertyCard key={p.property_id} property={p} isSaved />
          ))}
        </div>
      )}
    </div>
  )
}
