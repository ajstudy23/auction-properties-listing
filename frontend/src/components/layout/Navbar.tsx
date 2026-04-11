import { useState, useRef, useEffect } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import clsx from 'clsx'
import { LayoutDashboard, User, LogOut, ChevronDown } from 'lucide-react'

function initials(name: string | undefined, email: string | undefined): string {
  if (name?.trim()) {
    return name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)
  }
  return (email?.[0] ?? '?').toUpperCase()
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

  const avatar = initials(user?.name, user?.email)
  const isBroker = user?.role === 'BROKER'
  const isAdmin  = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
  const isInvestor = user?.role === 'INVESTOR'

  const navLinkClass = ({ isActive }: { isActive: boolean }) => clsx(
    'px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap',
    isActive ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100',
  )

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">

          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 flex-shrink-0">
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
              <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M3 10h18M3 14h18M3 6h18M3 18h16" />
              </svg>
            </div>
            <span className="font-bold text-gray-900 text-base leading-tight">
              Auction<span className="text-primary">Properties</span>
              <span className="hidden sm:inline text-gray-400 font-normal text-xs">.in</span>
            </span>
          </Link>

          {/* Desktop nav — role-specific primary actions */}
          <nav className="hidden md:flex items-center gap-1 flex-1 ml-4">
            <NavLink to="/properties" className={navLinkClass}>Browse</NavLink>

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

          {/* Desktop auth area */}
          <div className="hidden md:flex items-center gap-3 flex-shrink-0">
            {isAuthenticated ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setDropdown(o => !o)}
                  className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full border border-gray-200 hover:border-gray-300 hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                  aria-label="Account menu"
                >
                  <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                    {avatar}
                  </div>
                  <span className="text-sm font-medium text-gray-700 max-w-[100px] truncate">
                    {user?.name?.split(' ')[0] || 'Account'}
                  </span>
                  <ChevronDown className={clsx('h-4 w-4 text-gray-400 transition-transform', dropdownOpen && 'rotate-180')} />
                </button>

                {dropdownOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 z-50">
                    {/* User info */}
                    <div className="px-4 py-2.5 border-b border-gray-100 mb-1">
                      <p className="text-sm font-semibold text-gray-900 truncate">{user?.name || 'My Account'}</p>
                      <p className="text-xs text-gray-400 truncate">{user?.email}</p>
                    </div>

                    <Link to="/dashboard" onClick={() => setDropdown(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                      <LayoutDashboard className="h-4 w-4 text-gray-400" />
                      Dashboard
                    </Link>
                    <Link to="/profile" onClick={() => setDropdown(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                      <User className="h-4 w-4 text-gray-400" />
                      My Profile
                    </Link>

                    <div className="border-t border-gray-100 mt-1 pt-1">
                      <button onClick={handleSignOut}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors rounded-b-2xl">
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
                  className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors">
                  Log in
                </Link>
                <Link to="/auth/register"
                  className="px-4 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary-800 rounded-lg transition-colors shadow-sm">
                  Sign up free
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            className="md:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors"
            onClick={() => setMenuOpen(o => !o)}
            aria-label="Toggle menu"
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {menuOpen
                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              }
            </svg>
          </button>
        </div>
      </div>

      {/* ── Mobile menu overlay ── */}
      {menuOpen && (
        <div className="md:hidden fixed inset-0 top-16 z-40">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <div className="absolute top-0 left-0 right-0 bg-white border-b border-gray-200 shadow-lg">
            <div className="px-4 py-3 space-y-1">

              {/* User info (authenticated) */}
              {isAuthenticated && (
                <div className="flex items-center gap-3 px-3 py-3 bg-gray-50 rounded-xl mb-2">
                  <div className="h-9 w-9 rounded-full bg-primary flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                    {avatar}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{user?.name || 'My Account'}</p>
                    <p className="text-xs text-gray-500 truncate">{user?.role?.toLowerCase()}</p>
                  </div>
                </div>
              )}

              {/* Browse always visible */}
              <Link to="/properties"
                className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
                onClick={() => setMenuOpen(false)}>
                🏠 Browse Properties
              </Link>

              {isAuthenticated ? (
                <>
                  <Link to="/dashboard"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-gray-50"
                    onClick={() => setMenuOpen(false)}>
                    📊 Dashboard
                  </Link>

                  {isBroker && (
                    <>
                      <Link to="/broker/submissions"
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-gray-50"
                        onClick={() => setMenuOpen(false)}>
                        📋 My Submissions
                      </Link>
                      <Link to="/broker/submit"
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-gray-50"
                        onClick={() => setMenuOpen(false)}>
                        ➕ Submit Property
                      </Link>
                    </>
                  )}

                  {isInvestor && (
                    <Link to="/portfolio"
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-gray-50"
                      onClick={() => setMenuOpen(false)}>
                      💼 My Portfolio
                    </Link>
                  )}

                  {isAdmin && (
                    <Link to="/admin"
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-gray-50"
                      onClick={() => setMenuOpen(false)}>
                      ⚙️ Admin Panel
                    </Link>
                  )}

                  <Link to="/profile"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-gray-50"
                    onClick={() => setMenuOpen(false)}>
                    👤 My Profile
                  </Link>

                  <div className="border-t border-gray-100 pt-2 mt-2">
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
