import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Loader2, Lock } from 'lucide-react'
import { useAuth } from '../context/auth'
import { useLang } from '../i18n/useLang'
import {
  isValidSomaliaPhone,
  normalizeLocalPhoneDigits,
  phoneToAuthEmail,
  toE164SomaliaPhone,
} from '../lib/phone'
import { joinAllSavedOrders } from '../lib/orderApi'
import { getSavedOrders, getSavedPhone, savePhone } from '../lib/orderStorage'
import { PhoneInput } from '../components/PhoneInput'
import { Honeycomb } from '../components/Decor'

type Mode = 'login' | 'register'

interface LoginLocationState {
  orderId?: string
  token?: string
  name?: string
  phone?: string
}

export function Login() {
  const { t } = useLang()
  const { session, profile, loading, signIn, signUpCustomer } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const navState = (location.state ?? {}) as LoginLocationState

  const initialMode: Mode = params.get('mode') === 'register' ? 'register' : 'login'
  const orderId = navState.orderId?.trim() || params.get('orderId')?.trim() || ''
  const orderToken = navState.token?.trim() || params.get('t')?.trim() || ''
  const nextPath = params.get('next')?.trim() ?? ''

  const savedOrderFallback = orderId
    ? getSavedOrders().find((o) => o.order_id === orderId)
    : getSavedOrders()[0]
  const prefillName = (navState.name?.trim() || savedOrderFallback?.name?.trim() || '')
  const prefillPhoneRaw = (
    navState.phone?.trim() ||
    savedOrderFallback?.phone?.trim() ||
    getSavedPhone()
  )

  const [mode, setMode] = useState<Mode>(initialMode)

  // Login fields (Phone / Email toggle, phone by default)
  const [loginMethod, setLoginMethod] = useState<'phone' | 'email'>('phone')
  const [loginPhoneDigits, setLoginPhoneDigits] = useState(() =>
    normalizeLocalPhoneDigits(getSavedPhone()),
  )
  const [loginEmail, setLoginEmail] = useState('')
  const [password, setPassword] = useState('')

  // Register fields (prefilled from router state with saved order fallback, never from URL)
  const [name, setName] = useState(prefillName)
  const [phoneDigits, setPhoneDigits] = useState(() => normalizeLocalPhoneDigits(prefillPhoneRaw))
  const [pin, setPin] = useState('')
  const pinInputRef = useRef<HTMLInputElement>(null)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Auto-focus PIN when register form is opened with prefilled name and phone
  useEffect(() => {
    if (mode === 'register' && prefillName && normalizeLocalPhoneDigits(prefillPhoneRaw).length === 9) {
      pinInputRef.current?.focus()
    }
  }, [mode, prefillName, prefillPhoneRaw])

  // If already logged in, redirect according to profile role
  useEffect(() => {
    if (loading || submitting || !session || !profile) return
    if (profile.role === 'admin') {
      navigate(nextPath.startsWith('/admin') ? nextPath : '/admin', { replace: true })
    } else {
      navigate('/stamp-card', { replace: true })
    }
  }, [loading, submitting, session, profile, navigate, nextPath])

  const finishCustomerRedirect = async () => {
    const primary =
      orderId && orderToken ? { order_id: orderId, lookup_token: orderToken } : undefined
    await joinAllSavedOrders(primary)
    navigate('/stamp-card', {
      replace: true,
      state: orderId ? { milestoneOrderId: orderId, prevTotalMl: 0 } : undefined,
    })
  }

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)

    if (!password) {
      setError(t.auth.fillAllFields)
      return
    }

    let authEmail: string
    if (loginMethod === 'email') {
      const cleanedEmail = loginEmail.trim().toLowerCase()
      if (!cleanedEmail || !cleanedEmail.includes('@')) {
        setError(t.auth.fillAllFields)
        return
      }
      authEmail = cleanedEmail
    } else {
      const converted = phoneToAuthEmail(loginPhoneDigits)
      if (!converted) {
        setError(t.checkout.errors.phone)
        return
      }
      const e164 = toE164SomaliaPhone(loginPhoneDigits)
      if (e164) savePhone(e164)
      authEmail = converted
    }

    setSubmitting(true)
    try {
      const p = await signIn(authEmail, password)
      if (p?.role === 'admin') {
        navigate(nextPath.startsWith('/admin') ? nextPath : '/admin', { replace: true })
      } else {
        await finishCustomerRedirect()
      }
    } catch (err) {
      console.error('Login failed:', err)
      setError(t.auth.invalidCredentials)
    } finally {
      setSubmitting(false)
    }
  }

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)

    if (!name.trim()) {
      setError(t.auth.nameRequired)
      return
    }
    const e164Phone = toE164SomaliaPhone(phoneDigits)
    if (!e164Phone || !isValidSomaliaPhone(phoneDigits)) {
      setError(t.checkout.errors.phone)
      return
    }
    if (!/^\d{6}$/.test(pin)) {
      setError(t.auth.pinInvalid)
      return
    }

    setSubmitting(true)
    try {
      savePhone(e164Phone)
      const p = await signUpCustomer({
        phone: e164Phone,
        pin,
        name: name.trim(),
      })
      if (p?.role === 'admin') {
        navigate('/admin', { replace: true })
      } else {
        await finishCustomerRedirect()
      }
    } catch (err) {
      console.error('Sign up failed:', err)
      const msg = err instanceof Error ? err.message.toLowerCase() : ''
      if (msg.includes('already registered') || msg.includes('already exists')) {
        setError(t.auth.accountExists)
      } else {
        setError(t.auth.signupFailed)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
  }

  return (
    <section className="relative flex min-h-[75vh] items-center justify-center bg-cream px-4 py-8">
      <div className="relative w-full max-w-md overflow-hidden rounded-lg bg-dark p-6 text-cream shadow-lift sm:p-8">
        <Honeycomb className="opacity-[0.04]" />

        <div className="relative z-10">
          <div className="text-center">
            <img src="/light.svg" alt="Shahd Honey" width={160} height={44} className="mx-auto h-9 w-auto" />
            <div className="mt-4 flex items-center justify-center">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-cream/10 text-amber">
                <Lock size={18} strokeWidth={1.75} />
              </span>
            </div>
            <h1 className="mt-3 font-heading text-3xl font-medium text-cream">
              {mode === 'login' ? t.auth.loginTitle : t.auth.registerTitle}
            </h1>
            <p className="mt-1 font-body text-xs text-cream/70">
              {mode === 'login' ? t.auth.loginSubtitle : t.auth.registerSubtitle}
            </p>
          </div>

          {/* Mode tabs */}
          <div role="tablist" className="mt-5 grid grid-cols-2 rounded-lg border border-cream/15 bg-cream/5 p-1">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`min-h-[44px] rounded-md font-body text-xs font-semibold uppercase tracking-wider transition ${
                mode === 'login' ? 'bg-amber text-dark' : 'text-cream/70 hover:text-cream'
              }`}
            >
              {t.auth.loginTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`min-h-[44px] rounded-md font-body text-xs font-semibold uppercase tracking-wider transition ${
                mode === 'register' ? 'bg-amber text-dark' : 'text-cream/70 hover:text-cream'
              }`}
            >
              {t.auth.registerTab}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-red-800/50 bg-red-950/60 p-3 font-body text-xs text-red-200"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={(e) => void handleLogin(e)} className="mt-5 space-y-4">
              {/* Phone / Email toggle (Phone by default) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={loginMethod === 'phone' ? 'login-phone' : 'login-email'}
                    className="font-body text-xs font-semibold uppercase tracking-wider text-cream/80"
                  >
                    {loginMethod === 'phone' ? t.checkout.phone : t.auth.emailTab}
                  </label>
                  <div
                    role="group"
                    aria-label={t.auth.phoneOrEmail}
                    className="inline-flex rounded-full border border-cream/20 bg-cream/10 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('phone')
                        setError(null)
                      }}
                      aria-pressed={loginMethod === 'phone'}
                      className={`min-h-[44px] rounded-full px-3.5 font-body text-[0.7rem] font-semibold uppercase tracking-wider transition ${
                        loginMethod === 'phone'
                          ? 'bg-amber text-dark'
                          : 'text-cream/75 hover:text-cream'
                      }`}
                    >
                      {t.auth.phoneTab}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('email')
                        setError(null)
                      }}
                      aria-pressed={loginMethod === 'email'}
                      className={`min-h-[44px] rounded-full px-3.5 font-body text-[0.7rem] font-semibold uppercase tracking-wider transition ${
                        loginMethod === 'email'
                          ? 'bg-amber text-dark'
                          : 'text-cream/75 hover:text-cream'
                      }`}
                    >
                      {t.auth.emailTab}
                    </button>
                  </div>
                </div>

                {loginMethod === 'phone' ? (
                  <PhoneInput
                    id="login-phone"
                    value={loginPhoneDigits}
                    onChange={setLoginPhoneDigits}
                    placeholder={t.checkout.phonePlaceholder}
                    disabled={submitting}
                  />
                ) : (
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    disabled={submitting}
                    placeholder={t.auth.emailPlaceholder}
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="h-11 w-full rounded-[8px] border border-cream/20 bg-cream/10 px-4 font-body text-base text-cream placeholder:text-cream/40 transition focus:border-amber focus:bg-cream/15 focus:outline-none focus:ring-1 focus:ring-amber"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="login-pw"
                  className="mb-1.5 block font-body text-xs font-semibold uppercase tracking-wider text-cream/80"
                >
                  {t.auth.passwordOrPin}
                </label>
                <input
                  id="login-pw"
                  type="password"
                  autoComplete="current-password"
                  disabled={submitting}
                  placeholder={t.auth.passwordPlaceholder}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-[8px] border border-cream/20 bg-cream/10 px-4 font-body text-base text-cream placeholder:text-cream/40 transition focus:border-amber focus:bg-cream/15 focus:outline-none focus:ring-1 focus:ring-amber"
                />
              </div>

              <button type="submit" disabled={submitting} className="btn-amber min-h-[44px] w-full">
                {submitting && <Loader2 size={16} className="animate-spin" />}
                <span>{submitting ? t.auth.signingIn : t.auth.signInBtn}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleRegister(e)} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="reg-name"
                  className="mb-1.5 block font-body text-xs font-semibold uppercase tracking-wider text-cream/80"
                >
                  {t.checkout.fullName}
                </label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  disabled={submitting}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 w-full rounded-[8px] border border-cream/20 bg-cream/10 px-4 font-body text-base text-cream placeholder:text-cream/40 transition focus:border-amber focus:bg-cream/15 focus:outline-none focus:ring-1 focus:ring-amber"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="mb-1.5 block font-body text-xs font-semibold uppercase tracking-wider text-cream/80"
                >
                  {t.checkout.phone}
                </label>
                <PhoneInput
                  id="reg-phone"
                  value={phoneDigits}
                  onChange={setPhoneDigits}
                  placeholder={t.checkout.phonePlaceholder}
                  disabled={submitting}
                />
              </div>

              <div>
                <label
                  htmlFor="reg-pin"
                  className="mb-1.5 block font-body text-xs font-semibold uppercase tracking-wider text-cream/80"
                >
                  {t.auth.pinLabel}
                </label>
                <input
                  ref={pinInputRef}
                  id="reg-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  disabled={submitting}
                  placeholder="••••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="h-11 w-full rounded-[8px] border border-cream/20 bg-cream/10 px-4 font-body text-base tracking-[0.25em] text-cream placeholder:text-cream/40 transition focus:border-amber focus:bg-cream/15 focus:outline-none focus:ring-1 focus:ring-amber"
                />
                <p className="mt-1 font-body text-[0.7rem] text-cream/55">{t.auth.pinHint}</p>
              </div>

              <button type="submit" disabled={submitting} className="btn-amber min-h-[44px] w-full">
                {submitting && <Loader2 size={16} className="animate-spin" />}
                <span>{submitting ? t.auth.creatingAccount : t.auth.createAccountBtn}</span>
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-cream/10 pt-4 text-center">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-2 font-body text-xs text-cream/70 transition hover:text-cream"
            >
              <ArrowLeft size={16} />
              <span>{t.order.backHome}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
