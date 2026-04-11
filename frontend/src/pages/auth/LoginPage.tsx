import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { signIn, confirmSignIn, signOut } from 'aws-amplify/auth'
import { useAuthStore } from '@/store/authStore'

function resolveRedirect(returnUrl: string): string {
  const role = useAuthStore.getState().user?.role
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') return '/admin'
  if (role === 'BROKER') return returnUrl === '/dashboard' ? '/broker/submissions' : returnUrl
  return returnUrl
}
import Spinner from '@/components/ui/Spinner'
import { Building2 } from 'lucide-react'

const emailSchema = z.object({
  email:    z.string().email('Invalid email'),
  password: z.string().min(8, 'Minimum 8 characters'),
})

const phoneSchema = z.object({
  phone: z.string().regex(/^\+91[6-9]\d{9}$/, 'Enter valid Indian mobile: +91XXXXXXXXXX'),
})

const otpSchema = z.object({
  otp: z.string().length(6, 'Enter 6-digit OTP'),
})

type EmailForm  = z.infer<typeof emailSchema>
type PhoneForm  = z.infer<typeof phoneSchema>
type OtpForm    = z.infer<typeof otpSchema>

type Step = 'email' | 'phone' | 'otp'

export default function LoginPage() {
  const [step, setStep]     = useState<Step>('email')
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)
  const navigate   = useNavigate()
  const [params]   = useSearchParams()
  const returnUrl  = params.get('return') || '/dashboard'
  const { isAuthenticated, isLoading, initAuth } = useAuthStore()

  const emailForm = useForm<EmailForm>({ resolver: zodResolver(emailSchema) })
  const phoneForm = useForm<PhoneForm>({ resolver: zodResolver(phoneSchema) })
  const otpForm   = useForm<OtpForm>({ resolver: zodResolver(otpSchema) })

  async function onEmailLogin(data: EmailForm) {
    setError('')
    setLoading(true)
    try {
      await signIn({ username: data.email, password: data.password })
      await initAuth()
      navigate(resolveRedirect(returnUrl))
    } catch (e: unknown) {
      const msg = (e as Error).message || ''
      if (msg.includes('There is already a signed in user')) {
        await signOut()
        try {
          await signIn({ username: data.email, password: data.password })
          await initAuth()
          navigate(resolveRedirect(returnUrl))
        } catch (e2: unknown) {
          setError((e2 as Error).message || 'Login failed')
        }
      } else {
        setError(msg || 'Login failed')
      }
    } finally {
      setLoading(false)
    }
  }

  async function onPhoneSubmit(data: PhoneForm) {
    setError('')
    setLoading(true)
    try {
      await signIn({ username: data.phone, options: { authFlowType: 'CUSTOM_WITHOUT_SRP' } })
      setStep('otp')
    } catch (e: unknown) {
      setError((e as Error).message || 'Failed to send OTP')
    } finally {
      setLoading(false)
    }
  }

  async function onOtpSubmit(data: OtpForm) {
    setError('')
    setLoading(true)
    try {
      await confirmSignIn({ challengeResponse: data.otp })
      navigate(resolveRedirect(returnUrl))
    } catch (e: unknown) {
      setError((e as Error).message || 'Invalid OTP')
    } finally {
      setLoading(false)
    }
  }

  if (!isLoading && isAuthenticated) {
    return <Navigate to={resolveRedirect(returnUrl)} replace />
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Top nav */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
              <Building2 className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-gray-900 text-sm">
              Auction<span className="text-primary">Properties</span><span className="text-gray-400 font-normal">.in</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/properties" className="hidden sm:block text-sm text-gray-600 hover:text-gray-900 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors">
              Browse
            </Link>
            <Link to="/auth/register" className="text-sm font-medium text-white bg-primary hover:bg-primary-800 px-4 py-2 rounded-lg transition-colors">
              Sign up
            </Link>
          </div>
        </div>
      </header>

      {/* Form */}
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-gray-900">Welcome back</h1>
            <p className="mt-2 text-sm text-gray-500">Sign in to your account to continue</p>
          </div>

          <div className="card p-8">
            {error && (
              <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-100">{error}</div>
            )}

            {step === 'email' && (
              <form onSubmit={emailForm.handleSubmit(onEmailLogin)} className="space-y-4">
                <div>
                  <label className="label">Email address</label>
                  <input className="input" type="email" autoComplete="email" placeholder="you@example.com" {...emailForm.register('email')} />
                  {emailForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-red-600">{emailForm.formState.errors.email.message}</p>
                  )}
                </div>
                <div>
                  <label className="label">Password</label>
                  <input className="input" type="password" autoComplete="current-password" placeholder="••••••••" {...emailForm.register('password')} />
                  {emailForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-red-600">{emailForm.formState.errors.password.message}</p>
                  )}
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                  {loading ? <Spinner className="mx-auto" /> : 'Sign in'}
                </button>
              </form>
            )}

            {step === 'phone' && (
              <form onSubmit={phoneForm.handleSubmit(onPhoneSubmit)} className="space-y-4">
                <div>
                  <label className="label">Mobile Number</label>
                  <input className="input" type="tel" placeholder="+91XXXXXXXXXX" {...phoneForm.register('phone')} />
                  {phoneForm.formState.errors.phone && (
                    <p className="mt-1 text-xs text-red-600">{phoneForm.formState.errors.phone.message}</p>
                  )}
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading ? <Spinner className="mx-auto" /> : 'Send OTP'}
                </button>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={otpForm.handleSubmit(onOtpSubmit)} className="space-y-4">
                <p className="text-sm text-gray-600">Enter the 6-digit OTP sent to your phone.</p>
                <div>
                  <label className="label">OTP</label>
                  <input
                    className="input text-center tracking-widest text-lg"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    {...otpForm.register('otp')}
                  />
                  {otpForm.formState.errors.otp && (
                    <p className="mt-1 text-xs text-red-600">{otpForm.formState.errors.otp.message}</p>
                  )}
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading ? <Spinner className="mx-auto" /> : 'Verify OTP'}
                </button>
                <button type="button" onClick={() => setStep('phone')} className="text-xs text-primary hover:underline w-full text-center">
                  ← Change number
                </button>
              </form>
            )}

            <p className="mt-6 text-center text-sm text-gray-500">
              Don't have an account?{' '}
              <Link to="/auth/register" className="text-primary hover:underline font-semibold">Sign up free</Link>
            </p>
          </div>

          <p className="mt-4 text-center text-xs text-gray-400">
            <Link to="/" className="hover:text-gray-600">← Back to home</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
