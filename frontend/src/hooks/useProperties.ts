import { useQuery, useInfiniteQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyFilters } from '@/types'

export function useProperties(filters: Omit<PropertyFilters, 'page_token'>) {
  return useInfiniteQuery(
    ['properties', filters],
    async ({ pageParam }) => {
      const params: Record<string, string | number | undefined> = { ...filters }
      if (pageParam) params.page_token = pageParam
      const res = await api.get<ApiResponse<Property[]>>('/properties', { params })
      return res.data
    },
    {
      getNextPageParam: (lastPage) => lastPage.meta.next_page_token ?? undefined,
      staleTime: 60_000,
    },
  )
}

export function useProperty(id: string | undefined) {
  return useQuery(
    ['property', id],
    async () => {
      const res = await api.get<ApiResponse<Property>>(`/properties/${id}`)
      return res.data.data
    },
    { enabled: !!id },
  )
}

export function useSavedProperties() {
  return useQuery('saved-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/users/me/saved-properties')
    return res.data.data
  })
}
