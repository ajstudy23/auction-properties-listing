import { Link } from 'react-router-dom'
import { useQuery } from 'react-query'
import api from '@/lib/api'
import type { ApiResponse, Property } from '@/types'
import PropertyCard from '@/components/properties/PropertyCard'
import Spinner from '@/components/ui/Spinner'

interface MetaBank { bank_name: string; bank_slug: string; count: number }
interface MetaCity { state: string; state_code: string; cities: { city: string; city_slug: string; count: number }[] }
interface PlatformStats { total_active_properties: number; total_banks: number; total_cities: number }

const PROPERTY_TYPES = [
  { type: 'residential', label: 'Residential', icon: '🏠', desc: 'Flats, Villas & Houses' },
  { type: 'commercial',  label: 'Commercial',  icon: '🏢', desc: 'Offices & Shops'       },
  { type: 'industrial',  label: 'Industrial',  icon: '🏭', desc: 'Factories & Warehouses' },
  { type: 'land',        label: 'Land / Plot', icon: '🌳', desc: 'Agricultural & NA Plots' },
  { type: 'vehicle',     label: 'Vehicles',    icon: '🚗', desc: 'Cars, Trucks & Bikes'  },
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

  // Compute real platform stats from meta data
  const platformStats: PlatformStats | undefined = (banks !== undefined && citiesData !== undefined)
    ? {
        total_active_properties: featuredData?.length ?? 0, // placeholder until we have a count endpoint
        total_banks: banks?.length ?? 0,
        total_cities: citiesData?.reduce((n, s) => n + s.cities.length, 0) ?? 0,
      }
    : undefined

  return (
    <div className="bg-gray-50">

      {/* ── Hero ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-900 via-blue-800 to-blue-700 text-white">
        {/* Background pattern */}
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: 'radial-gradient(circle at 25% 50%, white 1px, transparent 1px), radial-gradient(circle at 75% 80%, white 1px, transparent 1px)', backgroundSize: '40px 40px' }}
        />
        <div className="relative max-w-5xl mx-auto px-4 py-16 sm:py-24 text-center">
          <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-sm border border-white/20 text-white/90 text-xs font-semibold px-3 py-1.5 rounded-full mb-5">
            <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse" />
            Live Auction Listings Across India
          </span>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight tracking-tight">
            Find Bank Auction<br />
            <span className="text-blue-300">Properties</span> Near You
          </h1>
          <p className="mt-4 text-base sm:text-lg text-blue-100 max-w-2xl mx-auto">
            Browse thousands of residential, commercial, and industrial properties auctioned by 50+ banks — often at below-market reserve prices.
          </p>

          {/* CTA buttons */}
          <div className="mt-8 flex flex-wrap gap-3 justify-center">
            <Link to="/properties" className="bg-white text-blue-800 font-semibold px-8 py-3 rounded-xl hover:bg-blue-50 transition-colors text-sm shadow-md">
              Browse All Properties
            </Link>
            <Link to="/auth/register" className="bg-white/15 backdrop-blur-sm border border-white/25 text-white font-semibold px-8 py-3 rounded-xl hover:bg-white/25 transition-colors text-sm">
              Sign up free
            </Link>
          </div>

          {/* Quick city chips */}
          <div className="mt-5 flex flex-wrap gap-2 justify-center">
            {QUICK_CITIES.map(({ label, slug }) => (
              <Link
                key={slug}
                to={`/properties?city=${slug}`}
                className="bg-white/10 hover:bg-white/20 border border-white/15 text-white/90 text-xs font-medium px-3.5 py-1.5 rounded-full transition-colors"
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── Stats bar ── */}
      <section className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-5 grid grid-cols-2 md:grid-cols-3 gap-0 divide-x divide-gray-100">
          {[
            {
              label: 'Banks Listed',
              value: platformStats ? (platformStats.total_banks > 0 ? `${platformStats.total_banks}` : '—') : '…',
              icon: '🏦',
            },
            {
              label: 'Cities Covered',
              value: platformStats ? (platformStats.total_cities > 0 ? `${platformStats.total_cities}` : '—') : '…',
              icon: '📍',
            },
            {
              label: 'Active Listings',
              value: platformStats ? (featuredData && featuredData.length >= 6 ? '6+' : featuredData ? String(featuredData.length) : '—') : '…',
              icon: '🏘️',
            },
          ].map(({ label, value, icon }) => (
            <div key={label} className="text-center px-4 py-2">
              <p className="text-xl font-bold text-primary flex items-center justify-center gap-1.5">
                <span>{icon}</span> {value}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Browse by property type ── */}
      <section className="max-w-7xl mx-auto px-4 py-10">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-gray-900">Browse by Type</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {PROPERTY_TYPES.map(({ type, label, icon, desc }) => (
            <Link
              key={type}
              to={`/properties?type=${type}`}
              className="bg-white rounded-2xl border border-gray-200 p-4 text-center hover:border-primary hover:shadow-md transition-all group"
            >
              <span className="text-3xl block mb-2 group-hover:scale-110 transition-transform">{icon}</span>
              <p className="text-sm font-semibold text-gray-900">{label}</p>
              <p className="text-xs text-gray-400 mt-0.5 leading-tight">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Featured listings ── */}
      <section className="max-w-7xl mx-auto px-4 pb-10">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Upcoming Auctions</h2>
            <p className="text-sm text-gray-500 mt-0.5">Properties with auctions coming up soon</p>
          </div>
          <Link to="/properties" className="text-sm text-primary hover:text-primary-800 font-medium flex items-center gap-1">
            View all
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(featuredData ?? []).map(p => (
              <PropertyCard key={p.property_id} property={p} />
            ))}
          </div>
        )}

        <div className="mt-6 text-center">
          <Link to="/properties" className="btn-primary inline-flex items-center gap-2 px-8">
            Browse All Properties
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </section>

      {/* ── Browse by bank ── */}
      {banks && banks.length > 0 && (
        <section className="bg-white border-y border-gray-200 py-10">
          <div className="max-w-7xl mx-auto px-4">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold text-gray-900">Browse by Bank</h2>
              <Link to="/properties" className="text-sm text-primary font-medium hover:underline">
                All banks →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {banks.map(b => (
                <Link
                  key={b.bank_slug}
                  to={`/properties?bank=${b.bank_slug}`}
                  className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 hover:border-primary hover:bg-blue-50 hover:text-primary transition-all group"
                >
                  <span className="text-sm font-medium text-gray-700 group-hover:text-primary truncate pr-2">
                    {b.bank_name}
                  </span>
                  <span className="text-xs text-gray-400 bg-gray-200 group-hover:bg-blue-100 group-hover:text-primary px-1.5 py-0.5 rounded-full flex-shrink-0 font-medium transition-colors">
                    {b.count}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Browse by state ── */}
      {citiesData && citiesData.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-10">
          <h2 className="text-xl font-bold text-gray-900 mb-5">Browse by State</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {citiesData.slice(0, 15).map(s => {
              const count = s.cities.reduce((n, c) => n + c.count, 0)
              return (
                <Link
                  key={s.state_code}
                  to={`/properties?state=${s.state_code}`}
                  className="bg-white rounded-2xl border border-gray-200 p-4 hover:border-primary hover:shadow-md transition-all text-center group"
                >
                  <p className="text-sm font-semibold text-gray-900 group-hover:text-primary transition-colors">
                    {s.state}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {count} listing{count !== 1 ? 's' : ''}
                  </p>
                  <p className="text-xs text-gray-300 mt-0.5">
                    {s.cities.length} cit{s.cities.length !== 1 ? 'ies' : 'y'}
                  </p>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {/* ── How it works ── */}
      <section className="bg-gradient-to-br from-blue-50 to-indigo-50 py-14">
        <div className="max-w-5xl mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-gray-900">How It Works</h2>
            <p className="text-gray-500 mt-2 text-sm">Simple 3-step process to find and bid on auction properties</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {/* Connector line (desktop) */}
            <div className="hidden md:block absolute top-8 left-1/3 right-1/3 h-0.5 bg-blue-200" />
            {[
              {
                step: '1',
                title: 'Browse & Filter',
                desc: 'Search properties by location, type, price range, and auction date across 50+ banks.',
                icon: '🔍',
              },
              {
                step: '2',
                title: 'Review Details',
                desc: 'View property details, auction notice documents, and location before the auction.',
                icon: '📋',
              },
              {
                step: '3',
                title: 'Participate',
                desc: 'Enquire for guidance, then participate directly in the bank auction per notice terms.',
                icon: '🏆',
              },
            ].map(({ step, title, desc, icon }) => (
              <div key={step} className="text-center relative z-10">
                <div className="w-16 h-16 rounded-2xl bg-primary text-white text-lg font-bold flex flex-col items-center justify-center mx-auto shadow-md mb-4">
                  <span className="text-2xl">{icon}</span>
                </div>
                <div className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold mb-2">
                  {step}
                </div>
                <h3 className="text-base font-semibold text-gray-900">{title}</h3>
                <p className="mt-2 text-sm text-gray-600 leading-relaxed max-w-xs mx-auto">{desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 text-center">
            <Link to="/auth/register" className="btn-primary inline-flex items-center gap-2 px-8 py-3">
              Get Started Free
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
            <p className="mt-3 text-xs text-gray-500">No credit card required · Free to browse</p>
          </div>
        </div>
      </section>
    </div>
  )
}
