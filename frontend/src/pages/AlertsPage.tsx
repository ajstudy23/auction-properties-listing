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

// ── India states ──────────────────────────────────────────────────────────────
const INDIA_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Delhi', 'Jammu & Kashmir', 'Ladakh', 'Puducherry', 'Chandigarh',
]

// ── Schema ────────────────────────────────────────────────────────────────────
const schema = z.object({
  name:       z.string().min(2, 'Enter alert name'),
  state:      z.string().optional(),
  city:       z.string().optional(),
  type:       z.string().optional(),
  bank:       z.string().optional(),
  min_price:  z.string().optional(),
  max_price:  z.string().optional(),
  auction_mode: z.string().optional(),
  frequency:  z.enum(['instant', 'daily', 'weekly']),
})
type FormData = z.infer<typeof schema>

// ── Filter chip ───────────────────────────────────────────────────────────────
const FILTER_LABELS: Record<string, string> = {
  state: 'State', city: 'City', type: 'Type', bank: 'Bank',
  min_price: 'Min Price', max_price: 'Max Price', auction_mode: 'Mode',
}

function formatFilterValue(key: string, value: string): string {
  if (key === 'min_price' || key === 'max_price') {
    const n = Number(value)
    if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)}Cr`
    if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(0)}L`
    return `₹${n.toLocaleString('en-IN')}`
  }
  return value
}

// ── Toggle switch ─────────────────────────────────────────────────────────────
function Toggle({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-gray-200'}`}
      role="switch"
      aria-checked={checked}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-1'}`}
      />
    </button>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function AlertsPage() {
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const qc = useQueryClient()

  const { data, isLoading } = useQuery('my-alerts', async () => {
    const res = await api.get<ApiResponse<Alert[]>>('/users/me/alerts')
    return res.data.data
  })

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { frequency: 'daily' },
  })

  const { mutate: createAlert, isLoading: isCreating } = useMutation(
    async (d: FormData) => {
      const filters: Record<string, string | number> = {}
      if (d.state) filters.state = d.state
      if (d.city)  filters.city  = d.city
      if (d.type)  filters.type  = d.type
      if (d.bank)  filters.bank  = d.bank
      if (d.auction_mode) filters.auction_mode = d.auction_mode
      if (d.min_price && !isNaN(Number(d.min_price))) filters.min_price = Number(d.min_price)
      if (d.max_price && !isNaN(Number(d.max_price))) filters.max_price = Number(d.max_price)
      await api.post('/users/me/alerts', { name: d.name, filters, frequency: d.frequency, is_active: true })
    },
    {
      onSuccess: () => {
        qc.invalidateQueries('my-alerts')
        setShowForm(false)
        form.reset()
      },
    },
  )

  const { mutate: deleteAlert, isLoading: isDeleting } = useMutation(
    async (alertId: string) => { await api.delete(`/users/me/alerts/${alertId}`) },
    {
      onSuccess: () => {
        qc.invalidateQueries('my-alerts')
        setDeleteTarget(null)
      },
    },
  )

  const { mutate: toggleAlert } = useMutation(
    async ({ id, active }: { id: string; active: boolean }) => {
      await api.put(`/users/me/alerts/${id}`, { is_active: active })
    },
    { onSuccess: () => qc.invalidateQueries('my-alerts') },
  )

  const alerts = data ?? []
  const activeCount = alerts.filter((a) => a.is_active).length

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Search Alerts</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Get notified when new properties match your criteria.
            {activeCount > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 text-emerald-700 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {activeCount} active
              </span>
            )}
          </p>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className={`flex items-center gap-1.5 text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors flex-shrink-0 ${
            showForm
              ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {showForm ? (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
              Cancel
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
              New Alert
            </>
          )}
        </button>
      </div>

      {/* Create alert form */}
      {showForm && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <h2 className="text-base font-semibold text-gray-900 mb-5">Create New Alert</h2>
          <form onSubmit={form.handleSubmit((d) => createAlert(d))} className="space-y-5">
            {/* Alert Name */}
            <div>
              <label className="label">Alert Name *</label>
              <input
                className="input"
                placeholder="e.g. Mumbai Residential under 1 Crore"
                {...form.register('name')}
              />
              {form.formState.errors.name && (
                <p className="mt-1 text-xs text-red-600">{form.formState.errors.name.message}</p>
              )}
            </div>

            {/* Location */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Location</p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">State</label>
                  <select className="input" {...form.register('state')}>
                    <option value="">Any State</option>
                    {INDIA_STATES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">City</label>
                  <input className="input" placeholder="e.g. Mumbai" {...form.register('city')} />
                </div>
              </div>
            </div>

            {/* Property */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Property Criteria</p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Property Type</label>
                  <select className="input" {...form.register('type')}>
                    <option value="">Any Type</option>
                    <option value="residential">Residential</option>
                    <option value="commercial">Commercial</option>
                    <option value="industrial">Industrial</option>
                    <option value="land">Land / Plot</option>
                    <option value="vehicle">Vehicle</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="label">Auction Mode</label>
                  <select className="input" {...form.register('auction_mode')}>
                    <option value="">Any Mode</option>
                    <option value="online">Online</option>
                    <option value="physical">Physical</option>
                    <option value="sarfaesi">SARFAESI</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Price range */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Price Range (Reserve Price)</p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Min Price (₹)</label>
                  <input
                    className="input"
                    type="number"
                    placeholder="e.g. 500000"
                    min={0}
                    {...form.register('min_price')}
                  />
                </div>
                <div>
                  <label className="label">Max Price (₹)</label>
                  <input
                    className="input"
                    type="number"
                    placeholder="e.g. 10000000"
                    min={0}
                    {...form.register('max_price')}
                  />
                </div>
              </div>
              <p className="text-xs text-gray-400 mt-1">Leave blank for no price limit</p>
            </div>

            {/* Bank + frequency */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Bank / Lender</label>
                <input className="input" placeholder="e.g. SBI, HDFC, ICICI" {...form.register('bank')} />
              </div>
              <div>
                <label className="label">Notification Frequency *</label>
                <select className="input" {...form.register('frequency')}>
                  <option value="instant">Instant (as listed)</option>
                  <option value="daily">Daily Digest</option>
                  <option value="weekly">Weekly Digest</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isCreating}
              className="w-full flex items-center justify-center gap-2 bg-emerald-600 text-white text-sm font-semibold py-3 rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50"
            >
              {isCreating ? <Spinner className="w-4 h-4" /> : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" /></svg>
                  Create Alert
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No alerts yet"
          description="Create an alert and we'll email you when new properties match your criteria."
        />
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => {
            const filterEntries = Object.entries(alert.filters).filter(([, v]) => v !== undefined && v !== null && v !== '')
            return (
              <div
                key={alert.alert_id}
                className={`group relative bg-white rounded-2xl border shadow-sm hover:shadow-md hover:-translate-y-px transition-all duration-150 overflow-hidden ${
                  alert.is_active ? 'border-gray-100' : 'border-gray-100 opacity-70'
                }`}
              >
                {/* Active indicator bar */}
                <div className={`absolute inset-y-0 left-0 w-0.5 ${alert.is_active ? 'bg-emerald-500' : 'bg-gray-300'}`} />

                <div className="p-4 pl-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      {/* Name + status */}
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-gray-900">{alert.name}</p>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          alert.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                        }`}>
                          {alert.is_active ? 'Active' : 'Paused'}
                        </span>
                      </div>

                      {/* Filter chips */}
                      {filterEntries.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {filterEntries.map(([k, v]) => (
                            <span
                              key={k}
                              className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-lg"
                            >
                              <span className="text-gray-400">{FILTER_LABELS[k] ?? k}:</span>{' '}
                              <span className="font-medium">{formatFilterValue(k, String(v))}</span>
                            </span>
                          ))}
                        </div>
                      )}
                      {filterEntries.length === 0 && (
                        <p className="text-xs text-gray-400 mt-1">All properties (no filters applied)</p>
                      )}

                      {/* Frequency + date */}
                      <p className="text-xs text-gray-400 mt-2 flex items-center gap-2">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                        </svg>
                        {alert.frequency === 'instant' ? 'Instant notifications' :
                         alert.frequency === 'daily'   ? 'Daily digest' : 'Weekly digest'}
                        <span>·</span>
                        Created {formatDate(alert.created_at)}
                      </p>
                    </div>

                    {/* Toggle + delete */}
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <div className="flex flex-col items-center gap-1">
                        <Toggle
                          checked={alert.is_active}
                          onChange={() => toggleAlert({ id: alert.alert_id, active: !alert.is_active })}
                        />
                        <span className="text-xs text-gray-400">{alert.is_active ? 'On' : 'Off'}</span>
                      </div>
                      <button
                        onClick={() => setDeleteTarget(alert.alert_id)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                        title="Delete alert"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-gray-900 text-center">Delete Alert?</h3>
            <p className="text-sm text-gray-500 text-center mt-1 mb-5">
              You won't receive notifications for this alert anymore.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteAlert(deleteTarget)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isDeleting ? <Spinner className="w-4 h-4" /> : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
