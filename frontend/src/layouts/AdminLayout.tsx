import React, { useState, useEffect } from 'react'
import { Outlet, NavLink, useLocation, Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import clsx from 'clsx'
import {
  LayoutDashboard, Building2, FileCheck2, MessageSquare,
  Users, ToggleLeft, X, ExternalLink, LogOut, ChevronRight,
  Menu, Bell,
} from 'lucide-react'

const NAV_SECTIONS: { label: string; items: { to: string; label: string; Icon: React.ElementType; exact?: boolean }[] }[] = [
  {
    label: 'Overview',
    items: [
      { to: '/admin',             label: 'Dashboard',      Icon: LayoutDashboard, exact: true },
    ],
  },
  {
    label: 'Content',
    items: [
      { to: '/admin/properties',  label: 'Properties',     Icon: Building2 },
      { to: '/admin/submissions', label: 'Submissions',    Icon: FileCheck2 },
    ],
  },
  {
    label: 'Users',
    items: [
      { to: '/admin/enquiries',   label: 'Enquiries',      Icon: MessageSquare },
      { to: '/admin/users',       label: 'Registered Users', Icon: Users },
    ],
  },
  {
    label: 'Settings',
    items: [
      { to: '/admin/feature-flags', label: 'Feature Flags', Icon: ToggleLeft },
    ],
  },
]

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN:  'Super Admin',
  ADMIN:        'Admin',
  BROKER:       'Broker',
  INVESTOR:     'Investor',
  RETAIL_BUYER: 'Buyer',
}

function getInitials(name?: string, email?: string): string {
  if (name?.trim()) {
    return name.trim().split(/\s+/).map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)
  }
  return (email?.[0] ?? 'A').toUpperCase()
}

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { user, signOut } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()

  // Close mobile sidebar on route change
  useEffect(() => { setSidebarOpen(false) }, [location.pathname])

  // Lock body scroll when mobile sidebar open
  useEffect(() => {
    if (sidebarOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [sidebarOpen])

  const initials = getInitials(user?.name, user?.email)
  const roleLabel = ROLE_LABELS[user?.role ?? ''] ?? user?.role ?? ''

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-16 flex-shrink-0 items-center justify-between px-5 border-b border-white/10">
        <Link to="/admin" className="flex items-center gap-2.5" onClick={() => setSidebarOpen(false)}>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20">
            <Building2 className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-tight">AuctionProp</p>
            <p className="text-[10px] text-slate-400 leading-tight font-medium uppercase tracking-wide">Admin Console</p>
          </div>
        </Link>
        <button
          className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white transition-colors lg:hidden"
          onClick={() => setSidebarOpen(false)}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* View Site shortcut */}
      <div className="px-3 pt-3">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-300 bg-white/5 hover:bg-white/10 border border-white/10 transition-all group"
        >
          <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
          <span>View Live Site</span>
          <ChevronRight className="h-3 w-3 ml-auto opacity-40 group-hover:opacity-80" />
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {NAV_SECTIONS.map(({ label, items }) => (
          <div key={label}>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400/70">
              {label}
            </p>
            <div className="space-y-0.5">
              {items.map(({ to, label: itemLabel, Icon, exact }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={exact}
                  className={({ isActive }) => clsx(
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                    isActive
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white',
                  )}
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={clsx('h-4 w-4 flex-shrink-0 transition-colors', isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-white')} />
                      <span>{itemLabel}</span>
                      {isActive && <div className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-500" />}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* User section */}
      <div className="flex-shrink-0 border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/8 px-3 py-2.5">
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-blue-600 text-xs font-bold text-white shadow-sm">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user?.name || user?.email}</p>
            <p className="text-[10px] text-slate-400 font-medium">{roleLabel}</p>
          </div>
          <button
            onClick={handleSignOut}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50">

      {/* ── Mobile overlay backdrop ── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ── */}
      <aside className={clsx(
        'fixed inset-y-0 left-0 z-50 w-64 flex-col',
        'bg-slate-900',
        'transform transition-transform duration-250 ease-in-out',
        'lg:flex lg:translate-x-0',
        sidebarOpen ? 'flex translate-x-0' : '-translate-x-full',
      )}>
        <SidebarContent />
      </aside>

      {/* ── Main content area ── */}
      <div className="flex min-h-screen flex-col lg:pl-64">

        {/* Top header */}
        <header className="sticky top-0 z-30 flex h-14 flex-shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 lg:px-6 shadow-sm">
          <div className="flex items-center gap-3">
            {/* Hamburger - mobile only */}
            <button
              className="lg:hidden rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Breadcrumb hint */}
            <div className="hidden lg:block">
              <p className="text-sm font-semibold text-slate-700 capitalize">
                {location.pathname.split('/').filter(Boolean).slice(1).join(' › ') || 'Dashboard'}
              </p>
            </div>

            {/* Mobile brand */}
            <div className="lg:hidden flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600">
                <Building2 className="h-4 w-4 text-white" />
              </div>
              <span className="font-bold text-slate-900 text-sm">Admin</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View site - header shortcut */}
            <Link
              to="/"
              className="hidden sm:flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>View site</span>
            </Link>

            {/* Notifications placeholder */}
            <button className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors relative">
              <Bell className="h-4 w-4" />
            </button>

            {/* User avatar */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-xs font-bold text-white shadow-sm">
                {initials}
              </div>
              <div className="hidden sm:block min-w-0">
                <p className="text-xs font-semibold text-slate-700 truncate max-w-[120px]">{user?.name?.split(' ')[0] || 'Admin'}</p>
                <p className="text-[10px] text-slate-400">{roleLabel}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>

        {/* Mobile bottom nav */}
        <nav className="lg:hidden sticky bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur-sm shadow-lg">
          {[
            { to: '/admin', label: 'Dashboard', Icon: LayoutDashboard, exact: true },
            { to: '/admin/properties', label: 'Properties', Icon: Building2 },
            { to: '/admin/submissions', label: 'Submissions', Icon: FileCheck2 },
            { to: '/admin/enquiries', label: 'Enquiries', Icon: MessageSquare },
            { to: '/admin/users', label: 'Users', Icon: Users },
          ].map(({ to, label, Icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              className={({ isActive }) => clsx(
                'flex flex-1 flex-col items-center gap-0.5 px-1 py-2.5 text-[10px] font-medium transition-colors',
                isActive ? 'text-blue-600' : 'text-slate-400',
              )}
            >
              {({ isActive }) => (
                <>
                  <Icon className={clsx('h-5 w-5', isActive ? 'text-blue-600' : 'text-slate-400')} />
                  <span className="truncate">{label}</span>
                  {isActive && <div className="absolute bottom-0 h-0.5 w-8 rounded-full bg-blue-600" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
