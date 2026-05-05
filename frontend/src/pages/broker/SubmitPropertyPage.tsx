/**
 * Broker property submission form.
 * Supports create and edit (via ?edit=<submission_id>).
 * After form submit a media-upload step is shown using the submission_id.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Submission, PropertyDocument } from '@/types'
import Spinner from '@/components/ui/Spinner'
import MediaUploader from '@/components/admin/MediaUploader'
import { ArrowLeft, CheckCircle2, Wand2 } from 'lucide-react'

// ── Indian states ────────────────────────────────────────────────────────────

const INDIAN_STATES: { name: string; code: string }[] = [
  { name: 'Andaman and Nicobar Islands', code: 'AN' },
  { name: 'Andhra Pradesh',              code: 'AP' },
  { name: 'Arunachal Pradesh',           code: 'AR' },
  { name: 'Assam',                       code: 'AS' },
  { name: 'Bihar',                       code: 'BR' },
  { name: 'Chandigarh',                  code: 'CH' },
  { name: 'Chhattisgarh',               code: 'CG' },
  { name: 'Delhi',                       code: 'DL' },
  { name: 'Goa',                         code: 'GA' },
  { name: 'Gujarat',                     code: 'GJ' },
  { name: 'Haryana',                     code: 'HR' },
  { name: 'Himachal Pradesh',            code: 'HP' },
  { name: 'Jammu and Kashmir',           code: 'JK' },
  { name: 'Jharkhand',                   code: 'JH' },
  { name: 'Karnataka',                   code: 'KA' },
  { name: 'Kerala',                      code: 'KL' },
  { name: 'Madhya Pradesh',              code: 'MP' },
  { name: 'Maharashtra',                 code: 'MH' },
  { name: 'Manipur',                     code: 'MN' },
  { name: 'Meghalaya',                   code: 'ML' },
  { name: 'Mizoram',                     code: 'MZ' },
  { name: 'Nagaland',                    code: 'NL' },
  { name: 'Odisha',                      code: 'OD' },
  { name: 'Puducherry',                  code: 'PY' },
  { name: 'Punjab',                      code: 'PB' },
  { name: 'Rajasthan',                   code: 'RJ' },
  { name: 'Tamil Nadu',                  code: 'TN' },
  { name: 'Telangana',                   code: 'TS' },
  { name: 'Uttar Pradesh',               code: 'UP' },
  { name: 'Uttarakhand',                 code: 'UK' },
  { name: 'West Bengal',                 code: 'WB' },
]

const CITIES_BY_STATE: Record<string, string[]> = {
  Maharashtra: [
    'Ahmednagar', 'Akola', 'Amravati', 'Aurangabad', 'Bhiwandi', 'Chandrapur',
    'Dhule', 'Ichalkaranji', 'Jalgaon', 'Kolhapur', 'Latur', 'Malegaon',
    'Mira-Bhayandar', 'Mumbai', 'Nagpur', 'Nanded', 'Nashik', 'Navi Mumbai',
    'Parbhani', 'Pimpri-Chinchwad', 'Pune', 'Sangli', 'Satara', 'Solapur',
    'Thane', 'Ulhasnagar', 'Vasai-Virar',
  ],
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').trim()
}

// ── Zod schema ───────────────────────────────────────────────────────────────

const schema = z.object({
  title:          z.string().min(5, 'Title must be at least 5 characters'),
  description:    z.string().optional(),
  property_type:  z.enum(['residential', 'commercial', 'industrial', 'land', 'vehicle', 'other']),
  sub_type:       z.string().optional(),
  area_sqft:      z.preprocess((v) => (v == null || v === '' ? undefined : v), z.number().optional()),
  bank_name:      z.string().min(2, 'Bank name is required'),
  bank_slug:      z.string().min(2),
  branch_name:    z.string().optional(),
  contact_person: z.string().optional(),
  contact_phone:  z.string().optional(),
  drt_case_ref:   z.string().optional(),
  address:        z.string().min(5, 'Address is required'),
  pincode:        z.string().length(6, 'Enter valid 6-digit pincode'),
  city:           z.string().min(2, 'City is required'),
  city_slug:      z.string().min(2),
  state:          z.string().min(2, 'State is required'),
  state_code:     z.string().min(2),
  reserve_price:  z.number({ invalid_type_error: 'Enter reserve price' }).positive(),
  emd_amount:     z.preprocess((v) => (v == null || v === '' ? undefined : v), z.number().optional()),
  market_price:           z.preprocess((v) => (v == null || v === '' ? undefined : v), z.number().positive().optional()),
  expected_monthly_rent:  z.preprocess((v) => (v == null || v === '' ? undefined : v), z.number().positive().optional()),
  auction_date:   z.string().min(1, 'Auction date is required'),
  auction_time:   z.string().optional(),
  auction_mode:   z.enum(['physical', 'online', 'sarfaesi']),
  auction_platform_url: z.string().url('Enter a valid URL').optional().or(z.literal('')),
})

type FormData = z.infer<typeof schema>

// ── UI helpers ───────────────────────────────────────────────────────────────

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden">
      <div className="border-b border-slate-100 px-6 py-4">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      <div className="p-6 space-y-4">{children}</div>
    </div>
  )
}

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null
  return <p className="mt-1 text-xs text-red-600">{msg}</p>
}

function BrokerYieldHint({ marketPrice, rent }: { marketPrice?: number; rent?: number }) {
  if (!marketPrice || !rent || marketPrice <= 0 || rent <= 0) {
    return <p className="mt-1 text-xs text-slate-400">Approx yield is auto-computed when both fields are filled</p>
  }
  const yieldPct = (rent * 12 / marketPrice) * 100
  return <p className="mt-1 text-xs text-emerald-600 font-medium">Approx annual yield: {yieldPct.toFixed(2)}%</p>
}

function DerivedField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <label className="label flex items-center gap-1">
        {label} <Wand2 className="h-3 w-3 text-slate-400" />
      </label>
      <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">
        {value || <span className="italic text-slate-300">auto-filled</span>}
      </div>
    </div>
  )
}

// ── Main component ──────────────────────────────────────────────────────────

export default function SubmitPropertyPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const editId = params.get('edit')

  // After form submit we enter media-upload step
  const [submittedId, setSubmittedId] = useState<string | null>(editId)
  const [mediaStep, setMediaStep] = useState(false)
  const [images, setImages]     = useState<string[]>([])
  const [videos, setVideos]     = useState<string[]>([])
  const [docs,   setDocs]       = useState<PropertyDocument[]>([])

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { property_type: 'residential', auction_mode: 'physical' },
  })

  // Fetch existing submission when editing
  const { data: existingSubmission, isLoading: loadingEdit } = useQuery(
    ['submission-edit', editId],
    async () => {
      const res = await api.get<ApiResponse<Submission>>(`/submissions/${editId}`)
      return res.data.data
    },
    { enabled: !!editId },
  )

  // Pre-populate form and media state when editing
  useEffect(() => {
    if (!existingSubmission) return
    const raw = existingSubmission.raw_property_data as Record<string, unknown>
    // Handle potential double-nesting from old submissions
    const d = (raw && typeof raw.raw_property_data === 'object' && raw.raw_property_data
      ? raw.raw_property_data
      : raw) as Record<string, unknown>

    form.reset({
      title:          (d.title as string)          ?? '',
      description:    (d.description as string)    ?? '',
      property_type:  (d.property_type as FormData['property_type']) ?? 'residential',
      sub_type:       (d.sub_type as string)       ?? '',
      area_sqft:      (d.area_sqft as number)      ?? undefined,
      bank_name:      (d.bank_name as string)      ?? '',
      bank_slug:      (d.bank_slug as string)      ?? '',
      branch_name:    (d.branch_name as string)    ?? '',
      contact_person: (d.contact_person as string) ?? '',
      contact_phone:  (d.contact_phone as string)  ?? '',
      drt_case_ref:   (d.drt_case_ref as string)   ?? '',
      address:        (d.address as string)        ?? '',
      pincode:        (d.pincode as string)        ?? '',
      city:           (d.city as string)           ?? '',
      city_slug:      (d.city_slug as string)      ?? '',
      state:          (d.state as string)          ?? '',
      state_code:     (d.state_code as string)     ?? '',
      reserve_price:  (d.reserve_price as number)  ?? undefined,
      emd_amount:     (d.emd_amount as number)     ?? undefined,
      market_price:            (d.market_price as number)            ?? undefined,
      expected_monthly_rent:   (d.expected_monthly_rent as number)   ?? undefined,
      auction_date:   (d.auction_date as string)   ?? '',
      auction_time:   (d.auction_time as string)   ?? '',
      auction_mode:   (d.auction_mode as FormData['auction_mode']) ?? 'physical',
      auction_platform_url: (d.auction_platform_url as string) ?? '',
    })

    // Load existing media (stored as top-level fields on submission)
    const sub = existingSubmission as unknown as Record<string, unknown>
    setImages(sub.images as string[] ?? [])
    setVideos(sub.videos as string[] ?? [])
    setDocs(sub.documents as PropertyDocument[] ?? [])
  }, [existingSubmission, form])

  const watchState       = form.watch('state')
  const watchCity        = form.watch('city')
  const watchBank        = form.watch('bank_name')
  const watchAuctionMode = form.watch('auction_mode')

  const derivedStateCode = INDIAN_STATES.find(s => s.name === watchState)?.code ?? form.watch('state_code') ?? ''
  const derivedCitySlug  = watchCity ? slugify(watchCity) : (form.watch('city_slug') ?? '')
  const derivedBankSlug  = watchBank ? slugify(watchBank) : (form.watch('bank_slug') ?? '')

  useEffect(() => {
    const code = INDIAN_STATES.find(s => s.name === watchState)?.code ?? ''
    form.setValue('state_code', code, { shouldValidate: false })
  }, [watchState, form])

  useEffect(() => {
    form.setValue('city_slug', watchCity ? slugify(watchCity) : '', { shouldValidate: false })
  }, [watchCity, form])

  useEffect(() => {
    form.setValue('bank_slug', watchBank ? slugify(watchBank) : '', { shouldValidate: false })
  }, [watchBank, form])

  const { mutate, isLoading, error } = useMutation(
    async (data: FormData) => {
      const stateMatch = INDIAN_STATES.find(s => s.name === data.state)
      const payload = {
        ...data,
        state_code: stateMatch?.code ?? data.state_code,
        city_slug: slugify(data.city),
        bank_slug: slugify(data.bank_name),
      }
      const clean = Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== ''))
      if (editId) {
        await api.put(`/submissions/${editId}`, clean)
        return editId
      } else {
        const res = await api.post<ApiResponse<Submission>>('/submissions', clean)
        return res.data.data.submission_id
      }
    },
    {
      onSuccess: (id) => {
        setSubmittedId(id)
        setMediaStep(true)
      },
    },
  )

  // ── Media upload step ────────────────────────────────────────────────────

  if (mediaStep && submittedId) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="mb-6 flex items-start gap-4 rounded-xl bg-green-50 px-5 py-4 ring-1 ring-green-200">
          <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-green-600 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-green-800">
              {editId ? 'Submission updated!' : 'Submission received!'}
            </p>
            <p className="mt-0.5 text-xs text-green-700">
              Now add photos, videos, and supporting documents to strengthen your submission.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden mb-6">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Upload Media</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Photos, videos, and auction documents — all optional but strongly recommended
            </p>
          </div>
          <div className="p-6">
            <MediaUploader
              propertyId={submittedId}
              entityPath={`/submissions/${submittedId}`}
              existingImages={images}
              existingVideos={videos}
              existingDocs={docs}
              onImageUploaded={(url) => setImages((i) => [...i, url])}
              onImageDeleted={(url) => setImages((i) => i.filter((x) => x !== url))}
              onVideoUploaded={(url) => setVideos((v) => [...v, url])}
              onVideoDeleted={(url) => setVideos((v) => v.filter((x) => x !== url))}
              onDocUploaded={(doc) => setDocs((d) => [...d, doc])}
              onDocDeleted={(key) => setDocs((d) => d.filter((x) => x.key !== key))}
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/broker/submissions')}
            className="btn-primary px-8 py-3"
          >
            Done — View My Submissions
          </button>
          <button
            onClick={() => setMediaStep(false)}
            className="btn-secondary"
          >
            Edit form details
          </button>
        </div>
      </div>
    )
  }

  // ── Form step ────────────────────────────────────────────────────────────

  if (loadingEdit) {
    return <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/broker/submissions')}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {editId ? 'Edit Submission' : 'Submit a Property'}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {editId
              ? 'Update details below. You can also add/remove media.'
              : 'Fill in all details. Our team will review and publish within 24 hours.'}
          </p>
        </div>
      </div>

      {/* API error */}
      {!!error && (
        <div className="mb-6 rounded-xl bg-red-50 px-5 py-4 text-sm text-red-700 ring-1 ring-red-200">
          {(error as Error).message || 'Submission failed. Please try again.'}
        </div>
      )}

      {/* Validation error summary */}
      {form.formState.submitCount > 0 && Object.keys(form.formState.errors).length > 0 && (
        <div className="mb-6 rounded-xl bg-amber-50 px-5 py-4 ring-1 ring-amber-200">
          <p className="text-sm font-semibold text-amber-800 mb-1">Please fix these before submitting:</p>
          <ul className="list-disc list-inside space-y-0.5">
            {Object.entries(form.formState.errors).map(([field, err]) => (
              <li key={field} className="text-xs text-amber-700">
                <span className="font-medium capitalize">{field.replace(/_/g, ' ')}</span>: {(err as { message?: string })?.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={form.handleSubmit((d) => mutate(d))} className="space-y-6">

        {/* Basic Information */}
        <Section title="Property Information">
          <div>
            <label className="label">Listing Title <span className="text-red-500">*</span></label>
            <input
              className={`input ${form.formState.errors.title ? 'input-error' : ''}`}
              placeholder="e.g. 2BHK Flat, Andheri West, Mumbai"
              {...form.register('title')}
            />
            <FieldError msg={form.formState.errors.title?.message} />
          </div>

          <div>
            <label className="label">Description <span className="text-slate-400 font-normal">(optional)</span></label>
            <textarea
              className="input min-h-[80px] resize-y"
              placeholder="Additional details about the property, legal info, inspection notes…"
              {...form.register('description')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Property Type <span className="text-red-500">*</span></label>
              <select className="input" {...form.register('property_type')}>
                <option value="residential">Residential</option>
                <option value="commercial">Commercial</option>
                <option value="industrial">Industrial</option>
                <option value="land">Land / Plot</option>
                <option value="vehicle">Vehicle</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="label">Area (sq ft) <span className="text-slate-400 font-normal">(optional)</span></label>
              <input
                className="input"
                type="number"
                placeholder="1200"
                {...form.register('area_sqft', { valueAsNumber: true })}
              />
            </div>
          </div>
        </Section>

        {/* Location */}
        <Section title="Location" subtitle="State and city codes are auto-filled">
          <div>
            <label className="label">Full Address <span className="text-red-500">*</span></label>
            <input
              className={`input ${form.formState.errors.address ? 'input-error' : ''}`}
              placeholder="Plot No. 5, MG Road, Bandra West…"
              {...form.register('address')}
            />
            <FieldError msg={form.formState.errors.address?.message} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">State <span className="text-red-500">*</span></label>
              <select
                className={`input ${form.formState.errors.state ? 'input-error' : ''}`}
                {...form.register('state')}
              >
                <option value="">— Select state —</option>
                {INDIAN_STATES.map(s => (
                  <option key={s.code} value={s.name}>{s.name}</option>
                ))}
              </select>
              <FieldError msg={form.formState.errors.state?.message} />
            </div>
            <div>
              <DerivedField label="State Code" value={derivedStateCode} />
              <input type="hidden" {...form.register('state_code')} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">City <span className="text-red-500">*</span></label>
              {CITIES_BY_STATE[watchState] ? (
                <select
                  className={`input ${form.formState.errors.city ? 'input-error' : ''}`}
                  {...form.register('city')}
                >
                  <option value="">— Select city —</option>
                  {CITIES_BY_STATE[watchState].map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              ) : (
                <input
                  className={`input ${form.formState.errors.city ? 'input-error' : ''}`}
                  placeholder="Enter city name"
                  {...form.register('city')}
                />
              )}
              <FieldError msg={form.formState.errors.city?.message} />
            </div>
            <div>
              <DerivedField label="City Slug" value={derivedCitySlug} />
              <input type="hidden" {...form.register('city_slug')} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Pincode <span className="text-red-500">*</span></label>
              <input
                className={`input ${form.formState.errors.pincode ? 'input-error' : ''}`}
                placeholder="400001"
                maxLength={6}
                {...form.register('pincode')}
              />
              <FieldError msg={form.formState.errors.pincode?.message} />
            </div>
          </div>
        </Section>

        {/* Bank & Auction */}
        <Section title="Bank & Auction Details">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">Bank Name <span className="text-red-500">*</span></label>
              <input
                className={`input ${form.formState.errors.bank_name ? 'input-error' : ''}`}
                placeholder="State Bank of India"
                {...form.register('bank_name')}
              />
              <FieldError msg={form.formState.errors.bank_name?.message} />
            </div>
            <div>
              <DerivedField label="Bank Slug" value={derivedBankSlug} />
              <input type="hidden" {...form.register('bank_slug')} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Reserve Price (₹) <span className="text-red-500">*</span></label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400 text-sm">₹</span>
                <input
                  className={`input pl-7 ${form.formState.errors.reserve_price ? 'input-error' : ''}`}
                  type="number"
                  placeholder="4500000"
                  {...form.register('reserve_price', { valueAsNumber: true })}
                />
              </div>
              <FieldError msg={form.formState.errors.reserve_price?.message} />
            </div>
            <div>
              <label className="label">EMD Amount (₹) <span className="text-slate-400 font-normal">(optional)</span></label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400 text-sm">₹</span>
                <input
                  className="input pl-7"
                  type="number"
                  placeholder="450000"
                  {...form.register('emd_amount', { valueAsNumber: true })}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Market Price (₹) <span className="text-slate-400 font-normal">(optional)</span></label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400 text-sm">₹</span>
                <input
                  className="input pl-7"
                  type="number"
                  placeholder="6500000"
                  {...form.register('market_price', { valueAsNumber: true })}
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">Estimated open-market value, used to compute approximate yield</p>
            </div>
            <div>
              <label className="label">Expected Monthly Rent (₹) <span className="text-slate-400 font-normal">(optional)</span></label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400 text-sm">₹</span>
                <input
                  className="input pl-7"
                  type="number"
                  placeholder="25000"
                  {...form.register('expected_monthly_rent', { valueAsNumber: true })}
                />
              </div>
              <BrokerYieldHint
                marketPrice={form.watch('market_price') as number | undefined}
                rent={form.watch('expected_monthly_rent') as number | undefined}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Auction Date <span className="text-red-500">*</span></label>
              <input
                className={`input ${form.formState.errors.auction_date ? 'input-error' : ''}`}
                type="date"
                {...form.register('auction_date')}
              />
              <FieldError msg={form.formState.errors.auction_date?.message} />
            </div>
            <div>
              <label className="label">Auction Time <span className="text-slate-400 font-normal">(optional)</span></label>
              <input className="input" type="time" {...form.register('auction_time')} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Auction Mode <span className="text-red-500">*</span></label>
              <select className="input" {...form.register('auction_mode')}>
                <option value="physical">Physical</option>
                <option value="online">Online</option>
                <option value="sarfaesi">SARFAESI</option>
              </select>
            </div>
            {(watchAuctionMode === 'online' || watchAuctionMode === 'sarfaesi') && (
              <div>
                <label className="label">Auction Platform URL</label>
                <input
                  className={`input ${form.formState.errors.auction_platform_url ? 'input-error' : ''}`}
                  type="url"
                  placeholder="https://..."
                  {...form.register('auction_platform_url')}
                />
                <FieldError msg={form.formState.errors.auction_platform_url?.message} />
              </div>
            )}
          </div>

          <div>
            <label className="label">DRT / Case Reference <span className="text-slate-400 font-normal">(optional)</span></label>
            <input className="input" placeholder="Case reference number" {...form.register('drt_case_ref')} />
          </div>
        </Section>

        {/* Bank Contact */}
        <Section title="Bank Contact" subtitle="Optional — helps users reach out directly">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Branch Name</label>
              <input className="input" placeholder="MG Road Branch" {...form.register('branch_name')} />
            </div>
            <div>
              <label className="label">Contact Person</label>
              <input className="input" placeholder="Mr. Ramesh" {...form.register('contact_person')} />
            </div>
          </div>
          <div>
            <label className="label">Contact Phone</label>
            <input className="input" type="tel" placeholder="+91..." {...form.register('contact_phone')} />
          </div>
        </Section>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={isLoading} className="btn-primary px-8 py-3">
            {isLoading
              ? <><Spinner className="mr-2" />{editId ? 'Saving…' : 'Submitting…'}</>
              : editId ? 'Save Changes' : 'Submit for Review'}
          </button>
          <Link to="/broker/submissions" className="btn-secondary">Cancel</Link>
        </div>

        <p className="text-xs text-slate-400">
          After submission, our team will review your listing and publish it within 24 hours.
          You'll receive an email notification once reviewed.
        </p>
      </form>
    </div>
  )
}
