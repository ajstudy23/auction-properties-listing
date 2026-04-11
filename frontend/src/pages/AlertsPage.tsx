import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import api from '@/lib/api'
import type { ApiResponse, Alert } from '@/types'
import { formatDate } from '@/lib/utils'
import Spinner from '@/components/ui/Spinner'
import EmptyState from '@/components/ui/EmptyState'

const schema = z.object({
  name:      z.string().min(2, 'Enter alert name'),
  state:     z.string().optional(),
  city:      z.string().optional(),
  type:      z.string().optional(),
  bank:      z.string().optional(),
  frequency: z.enum(['instant', 'daily', 'weekly']),
})
type FormData = z.infer<typeof schema>

export default function AlertsPage() {
  const [showForm, setShowForm] = useState(false)
  const qc = useQueryClient()

  const { data, isLoading } = useQuery('my-alerts', async () => {
    const res = await api.get<ApiResponse<Alert[]>>('/users/me/alerts')
    return res.data.data
  })

  const form = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { frequency: 'daily' } })

  const { mutate: createAlert, isLoading: isCreating } = useMutation(
    async (data: FormData) => {
      const filters: Record<string, string> = {}
      if (data.state) filters.state = data.state
      if (data.city)  filters.city  = data.city
      if (data.type)  filters.type  = data.type
      if (data.bank)  filters.bank  = data.bank
      await api.post('/users/me/alerts', { name: data.name, filters, frequency: data.frequency, is_active: true })
    },
    {
      onSuccess: () => {
        qc.invalidateQueries('my-alerts')
        setShowForm(false)
        form.reset()
      },
    },
  )

  const { mutate: deleteAlert } = useMutation(
    async (alertId: string) => { await api.delete(`/users/me/alerts/${alertId}`) },
    { onSuccess: () => qc.invalidateQueries('my-alerts') },
  )

  const { mutate: toggleAlert } = useMutation(
    async ({ id, active }: { id: string; active: boolean }) => {
      await api.put(`/users/me/alerts/${id}`, { is_active: active })
    },
    { onSuccess: () => qc.invalidateQueries('my-alerts') },
  )

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title">Search Alerts</h1>
          <p className="page-subtitle mt-1">Get notified when new properties match your criteria.</p>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="btn-primary"
        >
          {showForm ? 'Cancel' : '+ New Alert'}
        </button>
      </div>

      {/* Create alert form */}
      {showForm && (
        <div className="card p-6 mb-6">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Create Alert</h2>
          <form onSubmit={form.handleSubmit((d) => createAlert(d))} className="space-y-4">
            <div>
              <label className="label">Alert Name</label>
              <input className="input" placeholder="e.g. Mumbai Residential" {...form.register('name')} />
              {form.formState.errors.name && (
                <p className="mt-1 text-xs text-red-600">{form.formState.errors.name.message}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">State</label>
                <input className="input" placeholder="Maharashtra" {...form.register('state')} />
              </div>
              <div>
                <label className="label">City</label>
                <input className="input" placeholder="Mumbai" {...form.register('city')} />
              </div>
              <div>
                <label className="label">Property Type</label>
                <select className="input" {...form.register('type')}>
                  <option value="">Any</option>
                  <option value="residential">Residential</option>
                  <option value="commercial">Commercial</option>
                  <option value="industrial">Industrial</option>
                  <option value="land">Land / Plot</option>
                </select>
              </div>
              <div>
                <label className="label">Bank</label>
                <input className="input" placeholder="SBI, HDFC…" {...form.register('bank')} />
              </div>
            </div>
            <div>
              <label className="label">Notification Frequency</label>
              <select className="input" {...form.register('frequency')}>
                <option value="instant">Instant (as soon as listed)</option>
                <option value="daily">Daily digest</option>
                <option value="weekly">Weekly digest</option>
              </select>
            </div>
            <button type="submit" disabled={isCreating} className="btn-primary w-full">
              {isCreating ? <Spinner className="mx-auto" /> : 'Create Alert'}
            </button>
          </form>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          title="No alerts yet"
          description="Create an alert and we'll email you when new properties match your criteria."
        />
      ) : (
        <div className="space-y-3">
          {data!.map((alert) => (
            <div key={alert.alert_id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-gray-900">{alert.name}</p>
                    <span className={`badge ${alert.is_active ? 'badge-green' : 'badge-gray'}`}>
                      {alert.is_active ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {Object.entries(alert.filters).map(([k, v]) => v && (
                      <span key={k} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                        {k}: {String(v)}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 mt-2">
                    {alert.frequency} · Created {formatDate(alert.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleAlert({ id: alert.alert_id, active: !alert.is_active })}
                    className="text-xs text-gray-500 hover:text-gray-700"
                  >
                    {alert.is_active ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    onClick={() => deleteAlert(alert.alert_id)}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
