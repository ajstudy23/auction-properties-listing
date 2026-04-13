import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import MainLayout from '@/layouts/MainLayout'
import AdminLayout from '@/layouts/AdminLayout'
import ProtectedRoute from '@/routes/ProtectedRoute'
import PWAInstallBanner from '@/components/ui/PWAInstallBanner'

// Pages
import HomePage from '@/pages/HomePage'
import PropertiesPage from '@/pages/PropertiesPage'
import PropertyDetailPage from '@/pages/PropertyDetailPage'
import LoginPage from '@/pages/auth/LoginPage'
import RegisterPage from '@/pages/auth/RegisterPage'
import AuthCallbackPage from '@/pages/auth/AuthCallbackPage'
import DashboardPage from '@/pages/DashboardPage'
import SavedPropertiesPage from '@/pages/SavedPropertiesPage'
import EnquiriesPage from '@/pages/EnquiriesPage'
import AlertsPage from '@/pages/AlertsPage'
import ProfilePage from '@/pages/ProfilePage'
import BrokerSubmissionsPage from '@/pages/broker/BrokerSubmissionsPage'
import SubmitPropertyPage from '@/pages/broker/SubmitPropertyPage'
import InvestorPortfolioPage from '@/pages/investor/InvestorPortfolioPage'
import AdminDashboardPage from '@/pages/admin/AdminDashboardPage'
import AdminPropertiesPage from '@/pages/admin/AdminPropertiesPage'
import AdminSubmissionsPage from '@/pages/admin/AdminSubmissionsPage'
import AdminEnquiriesPage from '@/pages/admin/AdminEnquiriesPage'
import AdminUsersPage from '@/pages/admin/AdminUsersPage'
import AdminFeatureFlagsPage from '@/pages/admin/AdminFeatureFlagsPage'
import AdminPropertyFormPage from '@/pages/admin/AdminPropertyFormPage'
import AdminPropertyDetailPage from '@/pages/admin/AdminPropertyDetailPage'
import NotFoundPage from '@/pages/NotFoundPage'
import AboutPage from '@/pages/AboutPage'
import HowItWorksPage from '@/pages/HowItWorksPage'
import ContactPage from '@/pages/ContactPage'
import FaqPage from '@/pages/FaqPage'
import TermsPage from '@/pages/TermsPage'
import PrivacyPage from '@/pages/PrivacyPage'
import DisclaimerPage from '@/pages/DisclaimerPage'

export default function App() {
  const { initAuth } = useAuthStore()
  const { loadFlags } = useFeatureFlagStore()

  useEffect(() => {
    initAuth()
    loadFlags()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <Routes>
        {/* Auth routes */}
        <Route path="/auth/login"    element={<LoginPage />} />
        <Route path="/auth/register" element={<RegisterPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />

        {/* Public routes inside MainLayout */}
        <Route element={<MainLayout />}>
          <Route path="/"                          element={<HomePage />} />
          <Route path="/properties"                element={<PropertiesPage />} />
          <Route path="/properties/:state/:city/:slug" element={<PropertyDetailPage />} />
          <Route path="/properties/:id"            element={<PropertyDetailPage />} />
          <Route path="/about"                     element={<AboutPage />} />
          <Route path="/how-it-works"              element={<HowItWorksPage />} />
          <Route path="/contact"                   element={<ContactPage />} />
          <Route path="/faq"                       element={<FaqPage />} />
          <Route path="/terms"                     element={<TermsPage />} />
          <Route path="/privacy"                   element={<PrivacyPage />} />
          <Route path="/disclaimer"                element={<DisclaimerPage />} />

          {/* Authenticated user routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard"               element={<DashboardPage />} />
            <Route path="/saved"                   element={<SavedPropertiesPage />} />
            <Route path="/enquiries"               element={<EnquiriesPage />} />
            <Route path="/alerts"                  element={<AlertsPage />} />
            <Route path="/profile"                 element={<ProfilePage />} />
          </Route>

          {/* Broker routes */}
          <Route element={<ProtectedRoute roles={['BROKER']} />}>
            <Route path="/broker/submissions"      element={<BrokerSubmissionsPage />} />
            <Route path="/broker/submit"           element={<SubmitPropertyPage />} />
          </Route>

          {/* Investor routes */}
          <Route element={<ProtectedRoute roles={['INVESTOR']} />}>
            <Route path="/portfolio"               element={<InvestorPortfolioPage />} />
          </Route>
        </Route>

        {/* Admin panel inside AdminLayout */}
        <Route element={<ProtectedRoute roles={['ADMIN', 'SUPER_ADMIN']} />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin"                      element={<AdminDashboardPage />} />
            <Route path="/admin/properties"           element={<AdminPropertiesPage />} />
            <Route path="/admin/properties/new"       element={<AdminPropertyFormPage />} />
            <Route path="/admin/properties/:id/edit"  element={<AdminPropertyFormPage />} />
            <Route path="/admin/properties/:id"       element={<AdminPropertyDetailPage />} />
            <Route path="/admin/submissions"          element={<AdminSubmissionsPage />} />
            <Route path="/admin/enquiries"            element={<AdminEnquiriesPage />} />
            <Route path="/admin/users"                element={<AdminUsersPage />} />
            <Route path="/admin/feature-flags"        element={<AdminFeatureFlagsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <PWAInstallBanner />
    </>
  )
}
