import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { signUp, confirmSignUp, resendSignUpCode } from 'aws-amplify/auth'
import type { UserRole } from '@/types'
import Spinner from '@/components/ui/Spinner'
import { Building2 } from 'lucide-react'

const DIAL_CODES = [
  { code: '+91', flag: '🇮🇳', label: 'IN' },
  { code: '+1',  flag: '🇺🇸', label: 'US' },
  { code: '+44', flag: '🇬🇧', label: 'GB' },
  { code: '+971', flag: '🇦🇪', label: 'AE' },
  { code: '+65', flag: '🇸🇬', label: 'SG' },
  { code: '+61', flag: '🇦🇺', label: 'AU' },
]

const schema = z.object({
  full_name:    z.string().min(2, 'Enter your full name'),
  email:        z.string().email('Invalid email'),
  phone_number: z.string().regex(/^\d{6,15}$/, 'Enter a valid number (digits only)').or(z.literal('')).optional(),
  password:     z.string().min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Must contain uppercase')
    .regex(/[0-9]/, 'Must contain a number'),
  role:         z.enum(['RETAIL_BUYER', 'BROKER', 'INVESTOR'] as const),
})

const confirmSchema = z.object({ code: z.string().length(6, 'Enter 6-digit code') })

type FormData    = z.infer<typeof schema>
type ConfirmData = z.infer<typeof confirmSchema>

export default function RegisterPage() {
  const [step, setStep]         = useState<'form' | 'confirm'>('form')
  const [email, setEmail]       = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)
  const [dialCode, setDialCode] = useState('+91')
  const navigate = useNavigate()

  const form    = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { role: 'RETAIL_BUYER' } })
  const confirm = useForm<ConfirmData>({ resolver: zodResolver(confirmSchema) })

  async function onRegister(data: FormData) {
    setError('')
    setLoading(true)
    try {
      const userAttributes: Record<string, string> = {
        email: data.email,
        name:  data.full_name,
        'custom:role': data.role,
      }
      if (data.phone_number) {
        userAttributes['phone_number'] = `${dialCode}${data.phone_number}`
      }

      await signUp({
        username: data.email,
        password: data.password,
        options: { userAttributes },
      })
      setEmail(data.email)
      setStep('confirm')
    } catch (e: unknown) {
      setError((e as Error).message || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  async function onConfirm(data: ConfirmData) {
    setError('')
    setLoading(true)
    try {
      await confirmSignUp({ username: email, confirmationCode: data.code })
      navigate('/auth/login?confirmed=1')
    } catch (e: unknown) {
      setError((e as Error).message || 'Invalid code')
    } finally {
      setLoading(false)
    }
  }

  async function resend() {
    await resendSignUpCode({ username: email })
  }

  const ROLES: { value: UserRole; label: string; desc: string; icon: string }[] = [
    { value: 'RETAIL_BUYER', label: 'Buyer',    icon: '🏠', desc: 'Looking to purchase bank auction property' },
    { value: 'BROKER',       label: 'Broker',   icon: '🤝', desc: 'Submit and manage property listings'       },
    { value: 'INVESTOR',     label: 'Investor', icon: '📈', desc: 'Portfolio tracking and advanced analytics' },
  ]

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
            <Link to="/auth/login" className="text-sm font-medium text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors">
              Log in
            </Link>
          </div>
        </div>
      </header>

      {/* Form */}
      <div className="flex-1 flex items-start justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-gray-900">Create your account</h1>
            <p className="mt-2 text-sm text-gray-500">Start discovering bank auction properties today</p>
          </div>

          <div className="card p-8">
            {error && (
              <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-100">{error}</div>
            )}

            {step === 'form' ? (
              <form onSubmit={form.handleSubmit(onRegister)} className="space-y-4">
                <div>
                  <label className="label">Full Name</label>
                  <input className="input" type="text" autoComplete="name" placeholder="Raj Kumar" {...form.register('full_name')} />
                  {form.formState.errors.full_name && (
                    <p className="mt-1 text-xs text-red-600">{form.formState.errors.full_name.message}</p>
                  )}
                </div>

                <div>
                  <label className="label">Email address</label>
                  <input className="input" type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} />
                  {form.formState.errors.email && (
                    <p className="mt-1 text-xs text-red-600">{form.formState.errors.email.message}</p>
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

                <div>
                  <label className="label">Password</label>
                  <input className="input" type="password" autoComplete="new-password" placeholder="Min 8 chars, 1 uppercase, 1 number" {...form.register('password')} />
                  {form.formState.errors.password && (
                    <p className="mt-1 text-xs text-red-600">{form.formState.errors.password.message}</p>
                  )}
                </div>

                <div>
                  <label className="label">I am a…</label>
                  <div className="grid grid-cols-3 gap-2">
                    {ROLES.map(({ value, label, icon, desc }) => (
                      <label key={value} className="relative cursor-pointer">
                        <input type="radio" value={value} {...form.register('role')} className="sr-only" />
                        <div className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-gray-200 p-3 text-center transition-all hover:border-primary has-[:checked]:border-primary has-[:checked]:bg-blue-50 cursor-pointer">
                          <span className="text-xl">{icon}</span>
                          <span className="text-xs font-semibold text-gray-900">{label}</span>
                          <span className="text-[10px] text-gray-400 leading-tight hidden sm:block">{desc}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                  {loading ? <Spinner className="mx-auto" /> : 'Create account'}
                </button>

                <p className="text-xs text-center text-gray-400">
                  By signing up you agree to our{' '}
                  <Link to="/terms" className="text-primary hover:underline">Terms</Link> &{' '}
                  <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link>
                </p>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl bg-blue-50 border border-blue-100 p-4 text-center">
                  <p className="text-sm font-semibold text-blue-900">Check your email</p>
                  <p className="text-sm text-blue-700 mt-1">
                    We sent a code to <strong>{email}</strong>
                  </p>
                </div>
                <form onSubmit={confirm.handleSubmit(onConfirm)} className="space-y-4">
                  <div>
                    <label className="label">Verification Code</label>
                    <input
                      className="input text-center tracking-widest text-lg"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoFocus
                      placeholder="000000"
                      {...confirm.register('code')}
                    />
                    {confirm.formState.errors.code && (
                      <p className="mt-1 text-xs text-red-600">{confirm.formState.errors.code.message}</p>
                    )}
                  </div>
                  <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                    {loading ? <Spinner className="mx-auto" /> : 'Confirm email'}
                  </button>
                </form>
                <button onClick={resend} className="text-xs text-primary hover:underline w-full text-center">
                  Resend code
                </button>
              </div>
            )}

            <p className="mt-6 text-center text-sm text-gray-500">
              Already have an account?{' '}
              <Link to="/auth/login" className="text-primary hover:underline font-semibold">Sign in</Link>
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
