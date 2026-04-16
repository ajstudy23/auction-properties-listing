import { useState, useRef, useEffect } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import clsx from 'clsx'
import { User, LogOut, ChevronDown } from 'lucide-react'

function initials(name: string | undefined, email: string | undefined): string {
  if (name?.trim()) {
    return name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)
  }
  return (email?.[0] ?? '?').toUpperCase()
}

const ROLE_CONFIG: Record<string, { label: string; cls: string; dot: string }> = {
  SUPER_ADMIN:  { label: 'Super Admin', cls: 'bg-purple-100 text-purple-700',   dot: 'bg-purple-500'  },
  ADMIN:        { label: 'Admin',       cls: 'bg-red-100 text-red-700',         dot: 'bg-red-500'     },
  BROKER:       { label: 'Broker',      cls: 'bg-blue-100 text-blue-700',       dot: 'bg-blue-500'    },
  INVESTOR:     { label: 'Investor',    cls: 'bg-gold-100 text-gold-700',       dot: 'bg-gold-400'    },
  RETAIL_BUYER: { label: 'Buyer',       cls: 'bg-primary-100 text-primary-700', dot: 'bg-primary-400' },
}

export default function Navbar() {
  const { isAuthenticated, user, signOut } = useAuthStore()
  const [menuOpen, setMenuOpen]     = useState(false)
  const [dropdownOpen, setDropdown] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const navigate    = useNavigate()

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  useEffect(() => {
    if (menuOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  const handleSignOut = async () => {
    setDropdown(false)
    setMenuOpen(false)
    await signOut()
    navigate('/')
  }

  const avatar   = initials(user?.name, user?.email)
  const isBroker = user?.role === 'BROKER'
  const isAdmin  = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
  const isInvestor = user?.role === 'INVESTOR'

  const navLinkClass = ({ isActive }: { isActive: boolean }) => clsx(
    'px-3 py-1.5 text-sm font-medium transition-colors duration-150 rounded-md whitespace-nowrap',
    isActive
      ? 'text-primary'
      : 'text-ink-600 hover:text-ink-900',
  )

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-ink-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-[66px] items-center justify-between gap-4">

          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 flex-shrink-0 group">
            {/* Icon mark */}
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
              <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955a1.126 1.126 0 011.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
              </svg>
            </div>
            {/* Wordmark */}
            <div className="leading-none">
              <span className="font-bold text-ink-900 text-[18px] tracking-tight">
                Auction<span className="text-primary">Properties</span>
              </span>
              <span className="hidden sm:inline text-ink-300 font-normal text-sm">.in</span>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-0.5 flex-1 ml-6">
            <NavLink to="/properties" className={navLinkClass}>Browse</NavLink>

            {isAuthenticated && !isAdmin && (
              <NavLink to="/dashboard" className={navLinkClass}>Dashboard</NavLink>
            )}

            {isAuthenticated && isBroker && (
              <>
                <NavLink to="/broker/submissions" className={navLinkClass}>My Submissions</NavLink>
                <NavLink to="/broker/submit" className={navLinkClass}>Submit Property</NavLink>
              </>
            )}

            {isAuthenticated && isInvestor && (
              <NavLink to="/portfolio" className={navLinkClass}>My Portfolio</NavLink>
            )}

            {isAuthenticated && isAdmin && (
              <NavLink to="/admin" className={navLinkClass}>Admin Panel</NavLink>
            )}
          </nav>

          {/* Desktop auth */}
          <div className="hidden md:flex items-center gap-2 flex-shrink-0">
            {isAuthenticated ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setDropdown(o => !o)}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-full border border-ink-200 hover:border-ink-300 hover:bg-ink-50 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  aria-label="Account menu"
                >
                  <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                    {avatar}
                  </div>
                  <div className="flex flex-col items-start leading-none">
                    <span className="text-[13px] font-semibold text-ink-800 max-w-[80px] truncate">
                      {user?.name?.split(' ')[0] || 'Account'}
                    </span>
                    {user?.role && (() => {
                      const rc = ROLE_CONFIG[user.role]
                      return (
                        <span className={`mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${rc.cls}`}>
                          <span className={`w-1 h-1 rounded-full ${rc.dot}`} />
                          {rc.label}
                        </span>
                      )
                    })()}
                  </div>
                  <ChevronDown className={clsx('h-3.5 w-3.5 text-ink-400 transition-transform flex-shrink-0', dropdownOpen && 'rotate-180')} />
                </button>

                {dropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-ink-100 py-1 z-50">
                    <div className="px-4 py-3 border-b border-ink-100 mb-1">
                      <p className="text-sm font-semibold text-ink-900 truncate">{user?.name || 'My Account'}</p>
                      <p className="text-xs text-ink-400 truncate mt-0.5">{user?.email}</p>
                      {user?.role && (() => {
                        const rc = ROLE_CONFIG[user.role]
                        return (
                          <span className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full ${rc.cls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${rc.dot}`} />
                            {rc.label}
                          </span>
                        )
                      })()}
                    </div>

                    <Link to="/profile" onClick={() => setDropdown(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink-700 hover:bg-ink-50 transition-colors">
                      <User className="h-4 w-4 text-ink-400" />
                      My Profile
                    </Link>

                    <div className="border-t border-ink-100 mt-1 pt-1">
                      <button onClick={handleSignOut}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors rounded-b-xl">
                        <LogOut className="h-4 w-4" />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/auth/login"
                  className="px-4 py-2 text-sm font-medium text-ink-600 hover:text-ink-900 transition-colors">
                  Log in
                </Link>
                <Link to="/auth/register"
                  className="px-4 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary-600 rounded-lg transition-colors">
                  Sign up free
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            className="md:hidden p-2 rounded-lg text-ink-600 hover:bg-ink-100 transition-colors"
            onClick={() => setMenuOpen(o => !o)}
            aria-label="Toggle menu"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {menuOpen
                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              }
            </svg>
          </button>
        </div>
      </div>

      {/* ── Mobile overlay ── */}
      {menuOpen && (
        <div className="md:hidden fixed inset-0 top-[60px] z-40">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <div className="absolute top-0 left-0 right-0 bg-white border-b border-ink-100 shadow-xl">
            <div className="px-4 py-4 space-y-1">

              {isAuthenticated && (
                <div className="flex items-center gap-3 px-3 py-3 bg-ink-50 rounded-xl mb-3">
                  <div className="h-10 w-10 rounded-full bg-primary flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                    {avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink-900 truncate">{user?.name || 'My Account'}</p>
                    <p className="text-xs text-ink-400 truncate">{user?.email}</p>
                    {user?.role && (() => {
                      const rc = ROLE_CONFIG[user.role]
                      return (
                        <span className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${rc.cls}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${rc.dot}`} />
                          {rc.label}
                        </span>
                      )
                    })()}
                  </div>
                </div>
              )}

              <Link to="/properties"
                className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-ink-700 hover:bg-ink-50"
                onClick={() => setMenuOpen(false)}>
                🏠 Browse Properties
              </Link>

              {isAuthenticated ? (
                <>
                  <Link to="/dashboard"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-ink-700 hover:bg-ink-50"
                    onClick={() => setMenuOpen(false)}>
                    📊 Dashboard
                  </Link>

                  {isBroker && (
                    <>
                      <Link to="/broker/submissions"
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-ink-700 hover:bg-ink-50"
                        onClick={() => setMenuOpen(false)}>
                        📋 My Submissions
                      </Link>
                      <Link to="/broker/submit"
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-ink-700 hover:bg-ink-50"
                        onClick={() => setMenuOpen(false)}>
                        ➕ Submit Property
                      </Link>
                    </>
                  )}

                  {isInvestor && (
                    <Link to="/portfolio"
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-ink-700 hover:bg-ink-50"
                      onClick={() => setMenuOpen(false)}>
                      💼 My Portfolio
                    </Link>
                  )}

                  {isAdmin && (
                    <Link to="/admin"
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-ink-700 hover:bg-ink-50"
                      onClick={() => setMenuOpen(false)}>
                      ⚙️ Admin Panel
                    </Link>
                  )}

                  <Link to="/profile"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-ink-700 hover:bg-ink-50"
                    onClick={() => setMenuOpen(false)}>
                    👤 My Profile
                  </Link>

                  <div className="border-t border-ink-100 pt-2 mt-2">
                    <button onClick={handleSignOut}
                      className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm text-red-600 hover:bg-red-50">
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-2 pt-2">
                  <Link to="/auth/login"
                    className="btn-secondary w-full text-center py-3"
                    onClick={() => setMenuOpen(false)}>
                    Log in
                  </Link>
                  <Link to="/auth/register"
                    className="btn-primary w-full text-center py-3"
                    onClick={() => setMenuOpen(false)}>
                    Sign up free
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
