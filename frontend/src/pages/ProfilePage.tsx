import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import api from '@/lib/api'
import type { ApiResponse, UserProfile } from '@/types'
import { useAuthStore } from '@/store/authStore'
import Spinner from '@/components/ui/Spinner'
import Badge from '@/components/ui/Badge'

// ── Constants ────────────────────────────────────────────────────────────────

const DIAL_CODES = [
  { code: '+91',  flag: '🇮🇳', label: 'IN' },
  { code: '+1',   flag: '🇺🇸', label: 'US' },
  { code: '+44',  flag: '🇬🇧', label: 'GB' },
  { code: '+971', flag: '🇦🇪', label: 'AE' },
  { code: '+65',  flag: '🇸🇬', label: 'SG' },
  { code: '+61',  flag: '🇦🇺', label: 'AU' },
]

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
]

const ROLE_LABELS: Record<string, string> = {
  RETAIL_BUYER: 'Buyer',
  BROKER:       'Broker',
  INVESTOR:     'Investor',
  ADMIN:        'Admin',
  SUPER_ADMIN:  'Super Admin',
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function parsePhone(raw: string | undefined): { dialCode: string; number: string } {
  if (!raw) return { dialCode: '+91', number: '' }
  for (const { code } of DIAL_CODES) {
    if (raw.startsWith(code)) return { dialCode: code, number: raw.slice(code.length) }
  }
  return { dialCode: '+91', number: raw }
}

function initials(name: string | undefined, email: string): string {
  if (name?.trim()) {
    return name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)
  }
  return email[0].toUpperCase()
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })
}

// ── Schema ───────────────────────────────────────────────────────────────────

const schema = z.object({
  full_name:    z.string().min(2, 'Enter your full name'),
  phone_number: z.string().regex(/^\d{6,15}$/, 'Enter a valid number').or(z.literal('')).optional(),
  city:         z.string().max(100).optional(),
  state:        z.string().optional(),
})
type FormData = z.infer<typeof schema>

// ── Component ────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [dialCode, setDialCode] = useState('+91')

  const { data: profile, isLoading } = useQuery('my-profile', async () => {
    const res = await api.get<ApiResponse<UserProfile>>('/users/me')
    return res.data.data
  })

  const form = useForm<FormData>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (profile) {
      const { dialCode: dc, number } = parsePhone(profile.phone)
      setDialCode(dc)
      form.reset({
        full_name:    profile.full_name ?? '',
        phone_number: number,
        city:         profile.city  ?? '',
        state:        profile.state ?? '',
      })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile])

  const { mutate, isLoading: isSaving, isSuccess, isError } = useMutation(
    async (data: FormData) => {
      const phone = data.phone_number ? `${dialCode}${data.phone_number}` : ''
      await api.put('/users/me', {
        full_name: data.full_name,
        phone:     phone || undefined,
        city:      data.city  || undefined,
        state:     data.state || undefined,
      })
    },
    { onSuccess: () => qc.invalidateQueries('my-profile') },
  )

  if (isLoading) {
    return <div className="flex justify-center py-24"><Spinner className="h-8 w-8" /></div>
  }

  const avatar = initials(profile?.full_name ?? user?.name, user?.email ?? '')

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">

      {/* ── Header ── */}
      <div className="card p-6 flex items-center gap-5">
        <div className="h-16 w-16 rounded-full bg-primary flex items-center justify-center text-white text-xl font-bold flex-shrink-0">
          {avatar}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-900 truncate">
            {profile?.full_name || user?.email}
          </h1>
          <div className="mt-1 flex items-center gap-2 flex-wrap">
            <Badge variant={roleBadgeVariant(user?.role)}>
              {ROLE_LABELS[user?.role ?? ''] ?? user?.role}
            </Badge>
            {profile?.is_active === false && (
              <Badge variant="red">Inactive</Badge>
            )}
          </div>
          {profile?.created_at && (
            <p className="mt-1 text-xs text-gray-400">Member since {formatDate(profile.created_at)}</p>
          )}
        </div>
      </div>

      {/* ── Account Info ── */}
      <div className="card p-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">Account</h2>
        <dl className="space-y-3">
          <div className="flex justify-between text-sm">
            <dt className="text-gray-500">Email</dt>
            <dd className="text-gray-900 font-medium">{user?.email}</dd>
          </div>
          <div className="flex justify-between text-sm">
            <dt className="text-gray-500">User ID</dt>
            <dd className="text-gray-400 font-mono text-xs truncate max-w-[200px]">{profile?.user_id}</dd>
          </div>
          <div className="flex justify-between text-sm">
            <dt className="text-gray-500">Account status</dt>
            <dd className={profile?.is_active !== false ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
              {profile?.is_active !== false ? 'Active' : 'Inactive'}
            </dd>
          </div>
        </dl>
      </div>

      {/* ── Edit Profile ── */}
      <div className="card p-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">Personal Info</h2>

        <form onSubmit={form.handleSubmit((d) => mutate(d))} className="space-y-4">
          <div>
            <label className="label">Full Name</label>
            <input className="input" type="text" autoComplete="name" {...form.register('full_name')} />
            {form.formState.errors.full_name && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.full_name.message}</p>
            )}
          </div>

          <div>
            <label className="label">
              Mobile Number <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <div className="flex">
              <select
                value={dialCode}
                onChange={(e) => setDialCode(e.target.value)}
                className="input rounded-r-none border-r-0 w-28 flex-shrink-0 bg-gray-50 text-sm"
              >
                {DIAL_CODES.map(({ code, flag, label }) => (
                  <option key={code} value={code}>{flag} {code}</option>
                ))}
              </select>
              <input
                className="input rounded-l-none flex-1 min-w-0"
                type="tel"
                inputMode="numeric"
                placeholder={dialCode === '+91' ? '9876543210' : 'Number'}
                autoComplete="tel-national"
                {...form.register('phone_number')}
              />
            </div>
            {form.formState.errors.phone_number && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.phone_number.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">City</label>
              <input
                className="input"
                type="text"
                placeholder="e.g. Mumbai"
                {...form.register('city')}
              />
            </div>
            <div>
              <label className="label">State</label>
              <select className="input" {...form.register('state')}>
                <option value="">Select state</option>
                {INDIAN_STATES.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={isSaving} className="btn-primary">
              {isSaving ? <Spinner /> : 'Save changes'}
            </button>
            {isSuccess && <span className="text-sm text-green-600">Changes saved</span>}
            {isError   && <span className="text-sm text-red-600">Failed to save. Try again.</span>}
          </div>
        </form>
      </div>

    </div>
  )
}

function roleBadgeVariant(role: string | undefined): 'blue' | 'green' | 'yellow' | 'gray' {
  switch (role) {
    case 'SUPER_ADMIN': return 'blue'
    case 'ADMIN':       return 'blue'
    case 'BROKER':      return 'green'
    case 'INVESTOR':    return 'yellow'
    default:            return 'gray'
  }
}
