/**
 * Admin create/edit property form.
 * Routes:
 *   /admin/properties/new       — create
 *   /admin/properties/:id/edit  — edit
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery, useMutation } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property, PropertyDocument } from '@/types'
import MediaUploader from '@/components/admin/MediaUploader'
import Spinner from '@/components/ui/Spinner'
import { ArrowLeft, CheckCircle2, Eye, Wand2 } from 'lucide-react'

// ── Indian states & UTs ───────────────────────────────────────────────────────

const INDIAN_STATES: { name: string; code: string }[] = [
  { name: 'Andaman and Nicobar Islands', code: 'AN' },
  { name: 'Andhra Pradesh',              code: 'AP' },
  { name: 'Arunachal Pradesh',           code: 'AR' },
  { name: 'Assam',                       code: 'AS' },
  { name: 'Bihar',                       code: 'BR' },
  { name: 'Chandigarh',                  code: 'CH' },
  { name: 'Chhattisgarh',               code: 'CG' },
  { name: 'Dadra and Nagar Haveli',      code: 'DN' },
  { name: 'Daman and Diu',              code: 'DD' },
  { name: 'Delhi',                       code: 'DL' },
  { name: 'Goa',                         code: 'GA' },
  { name: 'Gujarat',                     code: 'GJ' },
  { name: 'Haryana',                     code: 'HR' },
  { name: 'Himachal Pradesh',            code: 'HP' },
  { name: 'Jammu and Kashmir',           code: 'JK' },
  { name: 'Jharkhand',                   code: 'JH' },
  { name: 'Karnataka',                   code: 'KA' },
  { name: 'Kerala',                      code: 'KL' },
  { name: 'Ladakh',                      code: 'LA' },
  { name: 'Lakshadweep',                 code: 'LD' },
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
  { name: 'Sikkim',                      code: 'SK' },
  { name: 'Tamil Nadu',                  code: 'TN' },
  { name: 'Telangana',                   code: 'TS' },
  { name: 'Tripura',                     code: 'TR' },
  { name: 'Uttar Pradesh',               code: 'UP' },
  { name: 'Uttarakhand',                 code: 'UK' },
  { name: 'West Bengal',                 code: 'WB' },
]

// ── Sub-type options by property type ─────────────────────────────────────────
// value must match backend AssetSubType enum in constants.py

type SubTypeOption = { value: string; label: string }

const SUB_TYPES: Record<string, SubTypeOption[]> = {
  residential: [
    { value: 'flat',             label: 'Flat / Apartment' },
    { value: 'villa',            label: 'Villa' },
    { value: 'house',            label: 'Independent House' },
    { value: 'row_house',        label: 'Row House' },
    { value: 'penthouse',        label: 'Penthouse' },
    { value: 'studio',           label: 'Studio Apartment' },
    { value: 'duplex',           label: 'Duplex' },
    { value: 'bungalow',         label: 'Bungalow' },
    { value: 'residential_plot', label: 'Residential Plot' },
    { value: 'other',            label: 'Other' },
  ],
  commercial: [
    { value: 'office',              label: 'Office Space' },
    { value: 'shop',                label: 'Shop / Showroom' },
    { value: 'warehouse',           label: 'Warehouse' },
    { value: 'hotel',               label: 'Hotel / Resort' },
    { value: 'restaurant',          label: 'Restaurant' },
    { value: 'commercial_building', label: 'Commercial Building' },
    { value: 'commercial_plot',     label: 'Commercial Plot' },
    { value: 'other',               label: 'Other' },
  ],
  industrial: [
    { value: 'factory',              label: 'Factory / Plant' },
    { value: 'warehouse',            label: 'Industrial Warehouse' },
    { value: 'industrial_plot',      label: 'Industrial Plot' },
    { value: 'industrial_building',  label: 'Industrial Building' },
    { value: 'machinery',            label: 'Machinery / Equipment' },
    { value: 'other',                label: 'Other' },
  ],
  land: [
    { value: 'agricultural_land', label: 'Agricultural Land' },
    { value: 'residential_plot',  label: 'Residential Plot' },
    { value: 'commercial_plot',   label: 'Commercial Plot' },
    { value: 'industrial_plot',   label: 'Industrial Plot' },
    { value: 'farm_land',         label: 'Farm Land' },
    { value: 'other',             label: 'Other' },
  ],
  vehicle: [
    { value: 'vehicle',            label: 'Car / SUV' },
    { value: 'truck',              label: 'Truck / Lorry' },
    { value: 'two_wheeler',        label: 'Two-Wheeler' },
    { value: 'commercial_vehicle', label: 'Commercial Vehicle' },
    { value: 'bus',                label: 'Bus / Coach' },
    { value: 'heavy_machinery',    label: 'Heavy Machinery' },
    { value: 'boat',               label: 'Boat / Vessel' },
    { value: 'other',              label: 'Other' },
  ],
  other: [
    { value: 'other', label: 'Other Asset' },
  ],
}

// ── Cities by state (hardcoded for major states; more can be added) ───────────

const CITIES_BY_STATE: Record<string, string[]> = {
  Maharashtra: [
    'Ahmednagar', 'Akola', 'Amravati', 'Aurangabad', 'Bhiwandi', 'Chandrapur',
    'Dhule', 'Ichalkaranji', 'Jalgaon', 'Kolhapur', 'Latur', 'Malegaon',
    'Mira-Bhayandar', 'Mumbai', 'Nagpur', 'Nanded', 'Nashik', 'Navi Mumbai',
    'Parbhani', 'Pimpri-Chinchwad', 'Pune', 'Sangli', 'Satara', 'Solapur',
    'Thane', 'Ulhasnagar', 'Vasai-Virar',
  ],
}

// ── Possession status options ─────────────────────────────────────────────────

const POSSESSION_STATUSES = [
  'Vacant',
  'Tenant Occupied',
  'Owner Occupied',
  'Under Construction',
  'Disputed',
  'Unknown',
]

// ── Zod schema ────────────────────────────────────────────────────────────────

const schema = z.object({
  title:           z.string().min(5, 'Title must be at least 5 characters'),
  description:     z.string().optional(),
  property_type:   z.enum(['residential', 'commercial', 'industrial', 'land', 'vehicle', 'other']),
  sub_type:        z.string().optional(),
  bank_name:       z.string().min(2, 'Bank name required'),
  bank_slug:       z.string().min(2, 'Bank slug required'),
  branch_name:     z.string().optional(),
  branch_address:  z.string().optional(),
  contact_person:  z.string().optional(),
  contact_phone:   z.string().optional(),
  drt_case_ref:    z.string().optional(),
  address:         z.string().min(5, 'Address required'),
  pincode:         z.string().length(6, 'Enter 6-digit pincode'),
  city:            z.string().min(2, 'City required'),
  city_slug:       z.string().min(2, 'City slug required'),
  state:           z.string().min(2, 'State required'),
  state_code:      z.string().min(2, 'State code required'),
  latitude:        z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().optional()),
  longitude:       z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().optional()),
  reserve_price:   z.number({ invalid_type_error: 'Enter reserve price' }).positive('Reserve price must be positive'),
  emd_amount:      z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().optional()),
  market_price:           z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().positive().optional()),
  expected_monthly_rent:  z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().positive().optional()),
  auction_date:    z.string().min(1, 'Auction date required'),
  auction_time:    z.string().optional(),
  auction_mode:    z.enum(['physical', 'online', 'sarfaesi']),
  auction_platform_url: z.string().url('Enter a valid URL').optional().or(z.literal('')),
  area_sqft:       z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().optional()),
  floor:           z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().optional()),
  property_age_years: z.preprocess((v) => (v == null || v === '' || (typeof v === 'number' && isNaN(v)) ? undefined : v), z.number().optional()),
  possession_status:  z.string().optional(),
  status:          z.enum(['draft', 'pending', 'active', 'archived', 'expired']),
})

type FormData = z.infer<typeof schema>

function slugify(s: string) {
  return s.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').trim()
}

// ── Section wrapper ───────────────────────────────────────────────────────────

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

// Live-computed yield hint shown under the Expected Monthly Rent input.
// Yield = (annual_rent / market_price) × 100 — only shown when both are present.
function YieldHint({ marketPrice, rent }: { marketPrice?: number; rent?: number }) {
  if (!marketPrice || !rent || marketPrice <= 0 || rent <= 0) {
    return <p className="mt-1 text-xs text-slate-400">Approx yield is auto-computed when both fields are filled</p>
  }
  const yieldPct = (rent * 12 / marketPrice) * 100
  return (
    <p className="mt-1 text-xs text-emerald-600 font-medium">
      Approx annual yield: {yieldPct.toFixed(2)}%
    </p>
  )
}

// Read-only derived field badge
function DerivedField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <label className="label flex items-center gap-1">
        {label}
        <Wand2 className="h-3 w-3 text-slate-400" />
      </label>
      <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">
        {value || <span className="italic text-slate-300">auto-filled</span>}
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export default function AdminPropertyFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit  = !!id
  const navigate = useNavigate()

  const [images, setImages] = useState<string[]>([])
  const [videos, setVideos] = useState<string[]>([])
  const [docs,   setDocs]   = useState<PropertyDocument[]>([])
  const [createdId, setCreatedId] = useState<string | null>(null)
  const effectiveId = id ?? createdId

  const { data: existing, isLoading: loadingProp } = useQuery(
    ['property', id],
    async () => {
      const res = await api.get<ApiResponse<Property>>(`/properties/${id}`)
      return res.data.data
    },
    { enabled: isEdit },
  )

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      property_type: 'residential',
      auction_mode:  'physical',
      status:        'active',
    },
  })

  const watchPropertyType = form.watch('property_type')
  const watchCity         = form.watch('city')
  const watchBank         = form.watch('bank_name')
  const watchState        = form.watch('state')
  const watchAuctionMode  = form.watch('auction_mode')

  // Derived display values (computed, never stored in form state)
  const derivedStateCode = INDIAN_STATES.find((s) => s.name === watchState)?.code ?? form.watch('state_code') ?? ''
  const derivedCitySlug  = watchCity  ? slugify(watchCity)  : (form.watch('city_slug')  ?? '')
  const derivedBankSlug  = watchBank  ? slugify(watchBank)  : (form.watch('bank_slug')  ?? '')

  // Pre-fill form when editing
  useEffect(() => {
    if (existing) {
      form.reset({
        title:               existing.title,
        description:         existing.description          ?? '',
        property_type:       existing.property_type        as FormData['property_type'],
        sub_type:            existing.sub_type             ?? '',
        bank_name:           existing.bank_name,
        bank_slug:           existing.bank_slug,
        branch_name:         existing.branch_name          ?? '',
        branch_address:      existing.branch_address       ?? '',
        contact_person:      existing.contact_person       ?? '',
        contact_phone:       existing.contact_phone        ?? '',
        drt_case_ref:        existing.drt_case_ref         ?? '',
        address:             existing.address,
        pincode:             existing.pincode,
        city:                existing.city,
        city_slug:           existing.city_slug,
        state:               existing.state,
        state_code:          existing.state_code,
        latitude:            existing.latitude            ?? undefined,
        longitude:           existing.longitude           ?? undefined,
        reserve_price:       existing.reserve_price,
        emd_amount:          existing.emd_amount          ?? undefined,
        market_price:           existing.market_price            ?? undefined,
        expected_monthly_rent:  existing.expected_monthly_rent   ?? undefined,
        auction_date:        existing.auction_date,
        auction_time:        existing.auction_time         ?? '',
        auction_mode:        existing.auction_mode         as FormData['auction_mode'],
        auction_platform_url: existing.auction_platform_url ?? '',
        area_sqft:           existing.area_sqft           ?? undefined,
        floor:               existing.floor               ?? undefined,
        property_age_years:  existing.property_age_years  ?? undefined,
        possession_status:   existing.possession_status    ?? '',
        status:              existing.status               as FormData['status'],
      })
      setImages(existing.images    ?? [])
      setVideos(existing.videos    ?? [])
      setDocs(existing.documents   ?? [])
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing])

  // Sync derived (slug/code) fields into form state so Zod can validate them.
  // These are hidden inputs computed from visible source fields.
  useEffect(() => {
    const code = INDIAN_STATES.find((s) => s.name === watchState)?.code ?? ''
    form.setValue('state_code', code, { shouldValidate: false })
  }, [watchState, form])

  useEffect(() => {
    form.setValue('city_slug', watchCity ? slugify(watchCity) : '', { shouldValidate: false })
  }, [watchCity, form])

  useEffect(() => {
    form.setValue('bank_slug', watchBank ? slugify(watchBank) : '', { shouldValidate: false })
  }, [watchBank, form])

  // Reset sub_type when property type changes (avoid stale value)
  useEffect(() => {
    form.setValue('sub_type', '')
  }, [watchPropertyType, form])

  const { mutate: save, isLoading: isSaving, error: saveError } = useMutation(
    async (data: FormData) => {
      // Always compute derived fields at submit time — don't trust hidden input values
      const stateMatch = INDIAN_STATES.find((s) => s.name === data.state)
      const raw = {
        ...data,
        state_code: stateMatch?.code ?? data.state_code,
        city_slug:  slugify(data.city),
        bank_slug:  slugify(data.bank_name),
      }
      // Strip empty strings for optional fields — backend enums reject '' but accept null/absent
      const payload = Object.fromEntries(
        Object.entries(raw).filter(([, v]) => v !== '')
      )
      if (isEdit) {
        const res = await api.put<ApiResponse<Property>>(`/properties/${id}`, payload)
        return res.data.data
      } else {
        const res = await api.post<ApiResponse<Property>>('/properties', payload)
        return res.data.data
      }
    },
    {
      onSuccess: (prop) => {
        if (!isEdit) setCreatedId(prop.property_id)
        else navigate('/admin/properties')
      },
    },
  )

  if (isEdit && loadingProp) {
    return <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
  }

  // ── Post-creation: media upload ─────────────────────────────────────────────

  if (!isEdit && createdId) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-5 py-4 ring-1 ring-emerald-200">
          <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-emerald-800">Property created successfully!</p>
            <p className="text-xs text-emerald-600">Upload photos, videos and documents below, then you're done.</p>
          </div>
        </div>

        <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Upload Media</h2>
            <p className="mt-0.5 text-xs text-slate-500">Photos, videos and documents — all optional</p>
          </div>
          <div className="p-6">
            <MediaUploader
              propertyId={createdId}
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

        <div className="flex flex-wrap gap-3">
          <button onClick={() => navigate('/admin/properties')} className="btn-primary">
            Done — go to properties
          </button>
          <Link to={`/properties/${createdId}`} className="btn-secondary flex items-center gap-2">
            <Eye className="h-4 w-4" />
            Preview listing
          </Link>
        </div>
      </div>
    )
  }

  // ── Main form ───────────────────────────────────────────────────────────────

  const subTypeOptions = SUB_TYPES[watchPropertyType] ?? []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/admin/properties')}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isEdit ? 'Edit Property' : 'New Property Listing'}
            </h1>
            {isEdit && <p className="mt-0.5 font-mono text-xs text-slate-400">{id}</p>}
          </div>
        </div>
      </div>

      {/* API error banner */}
      {saveError != null && (
        <div className="rounded-xl bg-red-50 px-5 py-4 text-sm text-red-700 ring-1 ring-red-200">
          {(saveError as Error).message || 'Failed to save. Check all required fields.'}
        </div>
      )}

      {/* Validation errors summary (shown after failed submit attempt) */}
      {form.formState.submitCount > 0 && Object.keys(form.formState.errors).length > 0 && (
        <div className="rounded-xl bg-amber-50 px-5 py-4 ring-1 ring-amber-200">
          <p className="text-sm font-semibold text-amber-800 mb-1">Please fix the following before saving:</p>
          <ul className="list-disc list-inside space-y-0.5">
            {Object.entries(form.formState.errors).map(([field, err]) => (
              <li key={field} className="text-xs text-amber-700">
                <span className="font-medium capitalize">{field.replace(/_/g, ' ')}</span>: {(err as { message?: string })?.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={form.handleSubmit((d) => save(d))} className="space-y-6">

        {/* ── Basic Information ─────────────────────────────────────────────── */}
        <Section title="Basic Information">
          {/* Title */}
          <div>
            <label className="label">Listing Title <span className="text-red-500">*</span></label>
            <input
              className={`input ${form.formState.errors.title ? 'input-error' : ''}`}
              placeholder="e.g. 2BHK Flat, Andheri West, Mumbai"
              {...form.register('title')}
            />
            <FieldError msg={form.formState.errors.title?.message} />
          </div>

          {/* Description */}
          <div>
            <label className="label">Description <span className="text-slate-400 font-normal">(optional)</span></label>
            <textarea
              className="input min-h-[90px] resize-y"
              placeholder="Detailed property description, special notes, legal information…"
              {...form.register('description')}
            />
          </div>

          {/* Property Type + Sub-type */}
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
              <label className="label">Sub-Type <span className="text-slate-400 font-normal">(optional)</span></label>
              <select
                className="input"
                {...form.register('sub_type')}
              >
                <option value="">— Select sub-type —</option>
                {subTypeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <FieldError msg={form.formState.errors.sub_type?.message} />
            </div>
          </div>

          {/* Area / Floor / Age */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Area (sq ft) <span className="text-slate-400 font-normal">(optional)</span></label>
              <input
                className="input"
                type="number"
                placeholder="1200"
                {...form.register('area_sqft', { valueAsNumber: true })}
              />
            </div>
            <div>
              <label className="label">Floor <span className="text-slate-400 font-normal">(optional)</span></label>
              <input
                className="input"
                type="number"
                placeholder="3"
                {...form.register('floor', { valueAsNumber: true })}
              />
            </div>
            <div>
              <label className="label">Age (years) <span className="text-slate-400 font-normal">(optional)</span></label>
              <input
                className="input"
                type="number"
                placeholder="10"
                {...form.register('property_age_years', { valueAsNumber: true })}
              />
            </div>
          </div>

          {/* Possession Status + Listing Status */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Possession Status <span className="text-slate-400 font-normal">(optional)</span></label>
              <select className="input" {...form.register('possession_status')}>
                <option value="">— Select —</option>
                {POSSESSION_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Listing Status <span className="text-red-500">*</span></label>
              <select className="input" {...form.register('status')}>
                <option value="active">Active (visible to public)</option>
                <option value="draft">Draft (hidden)</option>
                <option value="pending">Pending Review</option>
                <option value="archived">Archived</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </div>
        </Section>

        {/* ── Location ──────────────────────────────────────────────────────── */}
        <Section title="Location" subtitle="State and city codes are auto-filled">
          {/* Address */}
          <div>
            <label className="label">Full Address <span className="text-red-500">*</span></label>
            <input
              className={`input ${form.formState.errors.address ? 'input-error' : ''}`}
              placeholder="Plot No. 5, MG Road, Bandra West…"
              {...form.register('address')}
            />
            <FieldError msg={form.formState.errors.address?.message} />
          </div>

          {/* State dropdown + state code (derived) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">State <span className="text-red-500">*</span></label>
              <select
                className={`input ${form.formState.errors.state ? 'input-error' : ''}`}
                {...form.register('state')}
                defaultValue=""
              >
                <option value="" disabled>— Select state —</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.name}>{s.name}</option>
                ))}
              </select>
              <FieldError msg={form.formState.errors.state?.message} />
            </div>

            {/* State code: read-only, auto-derived */}
            <div>
              <DerivedField label="State Code" value={derivedStateCode} />
              {/* Hidden inputs keep these values in the form submission */}
              <input type="hidden" {...form.register('state_code')} />
            </div>
          </div>

          {/* City + city slug (derived) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">City <span className="text-red-500">*</span></label>
              {CITIES_BY_STATE[watchState] ? (
                <select
                  className={`input ${form.formState.errors.city ? 'input-error' : ''}`}
                  {...form.register('city')}
                  defaultValue=""
                >
                  <option value="" disabled>— Select city —</option>
                  {CITIES_BY_STATE[watchState].map((c) => (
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

            <DerivedField label="City Slug" value={derivedCitySlug} />
            <input type="hidden" {...form.register('city_slug')} />
          </div>

          {/* Pincode */}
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

          {/* Lat / Lng (optional) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Latitude <span className="text-slate-400 font-normal">(optional)</span></label>
              <input
                className="input"
                type="number"
                step="any"
                placeholder="19.0760"
                {...form.register('latitude', { valueAsNumber: true })}
              />
            </div>
            <div>
              <label className="label">Longitude <span className="text-slate-400 font-normal">(optional)</span></label>
              <input
                className="input"
                type="number"
                step="any"
                placeholder="72.8777"
                {...form.register('longitude', { valueAsNumber: true })}
              />
            </div>
          </div>
        </Section>

        {/* ── Bank & Auction Details ─────────────────────────────────────────── */}
        <Section title="Bank & Auction Details">

          {/* Bank Name + Bank Slug (derived) */}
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

            <DerivedField label="Bank Slug" value={derivedBankSlug} />
            <input type="hidden" {...form.register('bank_slug')} />
          </div>

          {/* Reserve Price + EMD */}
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

          {/* Market Price + Expected Monthly Rent (with derived yield hint) */}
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
              <YieldHint
                marketPrice={form.watch('market_price') as number | undefined}
                rent={form.watch('expected_monthly_rent') as number | undefined}
              />
            </div>
          </div>

          {/* Auction Date + Time */}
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
              <input
                className="input"
                type="time"
                {...form.register('auction_time')}
              />
              <p className="mt-1 text-xs text-slate-400">Select from the time picker or leave blank</p>
            </div>
          </div>

          {/* Auction Mode + Platform URL */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Auction Mode <span className="text-red-500">*</span></label>
              <select className="input" {...form.register('auction_mode')}>
                <option value="physical">Physical</option>
                <option value="online">Online</option>
                <option value="sarfaesi">SARFAESI</option>
              </select>
            </div>

            {watchAuctionMode === 'online' && (
              <div>
                <label className="label">Online Platform URL <span className="text-slate-400 font-normal">(optional)</span></label>
                <input
                  className={`input ${form.formState.errors.auction_platform_url ? 'input-error' : ''}`}
                  type="url"
                  placeholder="https://ibapi.in/..."
                  {...form.register('auction_platform_url')}
                />
                <FieldError msg={form.formState.errors.auction_platform_url?.message} />
              </div>
            )}
          </div>

          {/* DRT Case Ref */}
          <div>
            <label className="label">DRT / Case Reference <span className="text-slate-400 font-normal">(optional)</span></label>
            <input
              className="input"
              placeholder="e.g. DRT-Mumbai-2024-001"
              {...form.register('drt_case_ref')}
            />
          </div>
        </Section>

        {/* ── Branch & Contact ──────────────────────────────────────────────── */}
        <Section title="Branch & Contact" subtitle="Optional — for buyer enquiry routing">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Branch Name</label>
              <input className="input" placeholder="Andheri Branch" {...form.register('branch_name')} />
            </div>
            <div>
              <label className="label">Branch Address</label>
              <input className="input" placeholder="Full branch address" {...form.register('branch_address')} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Contact Person</label>
              <input className="input" placeholder="Branch Manager" {...form.register('contact_person')} />
            </div>
            <div>
              <label className="label">Contact Phone</label>
              <input className="input" placeholder="+91 98765 43210" {...form.register('contact_phone')} />
            </div>
          </div>
        </Section>

        {/* ── Media (edit mode) ─────────────────────────────────────────────── */}
        {isEdit && effectiveId && (
          <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Media</h2>
              <p className="mt-0.5 text-xs text-slate-500">Photos, videos and documents for this property</p>
            </div>
            <div className="p-6">
              <MediaUploader
                propertyId={effectiveId}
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
        )}

        {/* ── Submit ────────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-4 pb-4">
          <button type="submit" disabled={isSaving} className="btn-primary min-w-[160px]">
            {isSaving ? <Spinner /> : isEdit ? 'Save Changes' : 'Create Property'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/properties')}
            className="btn-secondary"
          >
            Cancel
          </button>
          {!isEdit && (
            <p className="text-xs text-slate-400">Media upload is available after saving</p>
          )}
        </div>
      </form>
    </div>
  )
}
