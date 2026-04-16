import { Link } from 'react-router-dom'
import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property } from '@/types'
import PropertyCard from '@/components/properties/PropertyCard'
import Spinner from '@/components/ui/Spinner'

interface MetaBank { bank_name: string; bank_slug: string; count: number }
interface MetaCity { state: string; state_code: string; cities: { city: string; city_slug: string; count: number }[] }

const PROPERTY_TYPES = [
  { type: 'residential', label: 'Residential', icon: '🏠', desc: 'Flats, Villas & Houses' },
  { type: 'commercial',  label: 'Commercial',  icon: '🏢', desc: 'Offices & Shops'        },
  { type: 'industrial',  label: 'Industrial',  icon: '🏭', desc: 'Factories & Warehouses'  },
  { type: 'land',        label: 'Land / Plot', icon: '🌳', desc: 'Agricultural & NA Plots' },
  { type: 'vehicle',     label: 'Vehicles',    icon: '🚗', desc: 'Cars, Trucks & Bikes'   },
]

const QUICK_CITIES = [
  { label: 'Mumbai',    slug: 'mumbai'    },
  { label: 'Delhi',     slug: 'delhi'     },
  { label: 'Bangalore', slug: 'bangalore' },
  { label: 'Hyderabad', slug: 'hyderabad' },
  { label: 'Chennai',   slug: 'chennai'   },
  { label: 'Pune',      slug: 'pune'      },
  { label: 'Ahmedabad', slug: 'ahmedabad' },
  { label: 'Kolkata',   slug: 'kolkata'   },
]

export default function HomePage() {
  const { data: featuredData, isLoading } = useQuery('featured-properties', async () => {
    const res = await api.get<ApiResponse<Property[]>>('/properties', {
      params: { limit: 6, sort_by: 'auction_date' },
    })
    return res.data.data
  })

  const { data: banks } = useQuery('meta-banks', async () => {
    const res = await api.get<ApiResponse<MetaBank[]>>('/meta/banks')
    return res.data.data.slice(0, 10)
  })

  const { data: citiesData } = useQuery('meta-cities', async () => {
    const res = await api.get<ApiResponse<MetaCity[]>>('/meta/cities')
    return res.data.data
  })

  const totalBanks  = banks?.length ?? 0
  const totalCities = citiesData?.reduce((n, s) => n + s.cities.length, 0) ?? 0

  return (
    <div className="bg-white">

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="relative bg-primary-50 overflow-hidden">
        {/* Soft radial blush */}
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/12 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-gold-300/20 rounded-full blur-[100px] pointer-events-none" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-32">
          {/* Live badge */}
          <div className="mb-6 inline-flex">
            <span className="inline-flex items-center gap-2 bg-white/70 border border-primary/20 text-ink-500 text-xs font-medium px-4 py-1.5 rounded-full tracking-wide shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              Live Auction Listings · India
            </span>
          </div>

          {/* Headline */}
          <h1 className="text-[clamp(2.5rem,6vw,5rem)] font-bold text-ink-900 leading-[1.05] tracking-tight max-w-3xl">
            Find Bank Auction<br />
            <span className="text-primary">Properties</span> Near You
          </h1>

          <p className="mt-5 text-[clamp(1rem,2vw,1.125rem)] text-ink-500 max-w-xl leading-relaxed font-normal">
            Residential, commercial &amp; industrial properties auctioned by 50+ banks — often at below-market reserve prices.
          </p>

          {/* CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/properties"
              className="inline-flex items-center gap-2 bg-primary hover:bg-primary-600 text-white font-semibold px-7 py-3 rounded-lg transition-colors duration-150 text-sm shadow-md shadow-primary/20"
            >
              Browse All Properties
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
              </svg>
            </Link>
            <Link
              to="/auth/register"
              className="inline-flex items-center gap-2 bg-white hover:bg-ink-50 border border-ink-200 text-ink-700 font-medium px-7 py-3 rounded-lg transition-all duration-150 text-sm shadow-sm"
            >
              Sign up free
            </Link>
          </div>

          {/* City chips */}
          <div className="mt-8 flex flex-wrap gap-2">
            <span className="text-xs text-ink-400 self-center mr-1">Quick search:</span>
            {QUICK_CITIES.map(({ label, slug }) => (
              <Link
                key={slug}
                to={`/properties?city=${slug}`}
                className="text-xs text-ink-500 hover:text-primary bg-white/60 hover:bg-white border border-ink-100 hover:border-primary/30 px-3 py-1.5 rounded-full transition-all duration-150 shadow-sm"
              >
                {label}
              </Link>
            ))}
          </div>
        </div>

        {/* Stats strip */}
        <div className="relative border-t border-primary/10 bg-white/40 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-3 gap-0">
            {[
              { label: 'Banks Listed',    value: totalBanks  > 0 ? `${totalBanks}+`  : '—' },
              { label: 'Cities Covered',  value: totalCities > 0 ? `${totalCities}+` : '—' },
              { label: 'Active Listings', value: featuredData ? (featuredData.length >= 6 ? '100+' : String(featuredData.length)) : '—' },
            ].map(({ label, value }, i) => (
              <div key={label} className={`text-center ${i > 0 ? 'border-l border-primary/10' : ''}`}>
                <p className="text-xl sm:text-2xl font-bold text-ink-900 tracking-tight">{value}</p>
                <p className="text-xs text-ink-400 mt-0.5 font-medium">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Browse by type ───────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-1">Categories</p>
            <h2 className="text-2xl font-bold text-ink-900 tracking-tight">Browse by Type</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {PROPERTY_TYPES.map(({ type, label, icon, desc }) => (
            <Link
              key={type}
              to={`/properties?type=${type}`}
              className="group bg-ink-50 hover:bg-primary rounded-xl p-5 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/20"
            >
              <span className="text-3xl block mb-2.5 group-hover:scale-110 transition-transform duration-200">{icon}</span>
              <p className="text-sm font-semibold text-ink-900 group-hover:text-white transition-colors">{label}</p>
              <p className="text-xs text-ink-400 group-hover:text-white/70 mt-0.5 leading-tight transition-colors">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Upcoming auctions ────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-1">Live</p>
            <h2 className="text-2xl font-bold text-ink-900 tracking-tight">Upcoming Auctions</h2>
            <p className="text-sm text-ink-500 mt-1">Properties with auction dates coming up soon</p>
          </div>
          <Link
            to="/properties"
            className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-primary transition-colors"
          >
            View all
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(featuredData ?? []).map(p => (
              <PropertyCard key={p.property_id} property={p} />
            ))}
          </div>
        )}

        <div className="mt-8 text-center">
          <Link to="/properties" className="inline-flex items-center gap-2 btn-dark px-8 py-3">
            Browse All Properties
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </section>

      {/* ── Browse by bank ───────────────────────────────────────────── */}
      {banks && banks.length > 0 && (
        <section className="bg-primary-50 border-y border-primary/8 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between mb-6">
              <div>
                <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-1">Banks</p>
                <h2 className="text-2xl font-bold text-ink-900 tracking-tight">Browse by Bank</h2>
              </div>
              <Link to="/properties" className="text-sm font-medium text-ink-500 hover:text-primary transition-colors">
                All banks →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
              {banks.map(b => (
                <Link
                  key={b.bank_slug}
                  to={`/properties?bank=${b.bank_slug}`}
                  className="group flex items-center justify-between bg-white border border-ink-100 rounded-xl px-4 py-3.5 hover:border-primary hover:shadow-md transition-all duration-150"
                >
                  <span className="text-sm font-medium text-ink-700 group-hover:text-primary transition-colors truncate pr-2">
                    {b.bank_name}
                  </span>
                  <span className="text-xs text-ink-400 bg-ink-100 group-hover:bg-primary/10 group-hover:text-primary px-1.5 py-0.5 rounded-full flex-shrink-0 font-medium transition-all">
                    {b.count}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Browse by state ──────────────────────────────────────────── */}
      {citiesData && citiesData.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="mb-6">
            <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-1">Locations</p>
            <h2 className="text-2xl font-bold text-ink-900 tracking-tight">Browse by State</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
            {citiesData.slice(0, 15).map(s => {
              const count = s.cities.reduce((n, c) => n + c.count, 0)
              return (
                <Link
                  key={s.state_code}
                  to={`/properties?state=${s.state_code}`}
                  className="group bg-white border border-ink-100 rounded-xl p-4 hover:border-primary hover:shadow-md transition-all duration-150 text-center"
                >
                  <p className="text-sm font-semibold text-ink-900 group-hover:text-primary transition-colors">
                    {s.state}
                  </p>
                  <p className="text-xs text-ink-400 mt-1">
                    {count} listing{count !== 1 ? 's' : ''}
                  </p>
                  <p className="text-xs text-ink-200 mt-0.5">
                    {s.cities.length} cit{s.cities.length !== 1 ? 'ies' : 'y'}
                  </p>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {/* ── How it works ─────────────────────────────────────────────── */}
      <section className="bg-primary-50 border-t border-primary/8 py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-3">Simple process</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-ink-900 tracking-tight">How It Works</h2>
            <p className="text-ink-400 mt-3 text-base max-w-md mx-auto">Three steps to find and participate in bank auction properties</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
            <div className="hidden md:block absolute top-8 left-[calc(33%-1px)] right-[calc(33%-1px)] h-px bg-primary/15" />
            {[
              { step: '01', title: 'Browse & Filter',  desc: 'Search by location, type, price range, and auction date across 50+ banks.',             icon: '🔍' },
              { step: '02', title: 'Review Details',   desc: 'View property information, auction documents, and location before the auction.',         icon: '📋' },
              { step: '03', title: 'Participate',      desc: 'Enquire for guidance, then participate directly in the bank auction per the notice.',    icon: '🏆' },
            ].map(({ step, title, desc, icon }) => (
              <div key={step} className="relative z-10 text-center group">
                <div className="w-16 h-16 rounded-2xl bg-white border border-primary/15 group-hover:bg-primary group-hover:border-primary flex items-center justify-center mx-auto mb-5 transition-all duration-200 shadow-sm">
                  <span className="text-2xl">{icon}</span>
                </div>
                <p className="text-xs text-gold-500 font-bold tracking-widest mb-2">{step}</p>
                <h3 className="text-base font-semibold text-ink-900">{title}</h3>
                <p className="mt-2 text-sm text-ink-400 leading-relaxed max-w-xs mx-auto">{desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 text-center">
            <Link
              to="/auth/register"
              className="inline-flex items-center gap-2 bg-primary hover:bg-primary-600 text-white font-semibold px-8 py-3.5 rounded-lg transition-colors text-sm shadow-md shadow-primary/20"
            >
              Get Started Free
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
            <p className="mt-3 text-xs text-ink-400">No credit card required · Free to browse</p>
          </div>
        </div>
      </section>
    </div>
  )
}
