import { useEffect, useState } from 'react'
import Login from './pages/Login'
import Register from './pages/Register'
import OtpVerification from './components/auth/OtpVerification'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Dashboard from './pages/Dashboard'
import type { Session } from './types'
import { clearAuthTokens, SESSION_EXPIRED_EVENT } from './lib/api'
import { clearDashboardCache } from './lib/dashboardCache'

// Extended page type to include 'otp'
type Page = 'login' | 'signup' | 'otp' | 'forgot-password' | 'reset-password' | 'dashboard'

const SESSION_STORAGE_KEY = 'spaces-hm-session'

function readStoredSession(): Session | null {
  try {
    const stored =
      window.localStorage.getItem(SESSION_STORAGE_KEY) ||
      window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!stored) return null

    const session: unknown = JSON.parse(stored)
    return session && typeof session === 'object' && !Array.isArray(session)
      ? (session as Session)
      : null
  } catch {
    return null
  }
}

function App() {
  const [session, setSession] = useState<Session | null>(readStoredSession)
  const [page, setPage] = useState<Page>(() => (session ? 'dashboard' : 'login'))
  const [resetToken, setResetToken] = useState('')
  const [otpEmail, setOtpEmail] = useState('')
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState('')

  useEffect(() => {
    const handleSessionExpired = (event: Event) => {
      const { message } = (event as CustomEvent<{ message?: string }>).detail || {}
      clearAuthTokens()
      for (const storage of [window.localStorage, window.sessionStorage]) {
        storage.removeItem(SESSION_STORAGE_KEY)
      }
      clearDashboardCache(session)
      setSession(null)
      setPage('login')
      setSessionExpiredNotice(message || '')
    }

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [session])

  useEffect(() => {
    if (!sessionExpiredNotice) return
    const timeout = window.setTimeout(() => setSessionExpiredNotice(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [sessionExpiredNotice])

  const handleAuthenticated = (nextSession: Session, remember = true) => {
    try {
      const storage = remember ? window.localStorage : window.sessionStorage
      const otherStorage = remember ? window.sessionStorage : window.localStorage
      otherStorage.removeItem(SESSION_STORAGE_KEY)
      storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession))
    } catch (error) {
      console.error('Unable to persist the signed-in session:', error)
    }
    setSession(nextSession)
    setPage('dashboard')
  }

  const handleSignOut = () => {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      storage.removeItem(SESSION_STORAGE_KEY)
    }
    clearDashboardCache(session)
    clearAuthTokens()
    setSession(null)
    setPage('login')
  }

  const handleNavigateOtp = (email: string) => {
    setOtpEmail(email)
    setPage('otp')
  }

  const handleNavigateResetPassword = (nextToken: string) => {
    setResetToken(nextToken)
    setPage('reset-password')
  }

  return (
    <div className="h-screen h-[100dvh] w-full max-w-full overflow-x-hidden overflow-y-hidden bg-canvas font-sans text-ink antialiased">
      {page === 'login' && (
        <Login
          onAuthenticated={handleAuthenticated}
          onNavigateSignup={() => setPage('signup')}
          onNavigateForgotPassword={() => setPage('forgot-password')}
        />
      )}

      {page === 'signup' && (
        <Register
          onAuthenticated={handleAuthenticated}
          onNavigateLogin={() => setPage('login')}
          onNavigateOtp={handleNavigateOtp}
        />
      )}

      {page === 'otp' && (
        <div className="flex h-full w-full items-center justify-center p-4">
          <OtpVerification
            email={otpEmail}
            onNavigateLogin={() => {
              setOtpEmail('')
              setPage('login')
            }}
          />
        </div>
      )}

      {page === 'forgot-password' && (
        <ForgotPassword
          onNavigateLogin={() => setPage('login')}
          onNavigateResetPassword={handleNavigateResetPassword}
        />
      )}

      {page === 'reset-password' && (
        <ResetPassword
          token={resetToken}
          onNavigateLogin={() => {
            setResetToken('')
            setPage('login')
          }}
        />
      )}

      {page === 'dashboard' && session && (
        <Dashboard
          session={session}
          onSignOut={handleSignOut}
        />
      )}

      {/* Fallback route if page is 'dashboard' but session is null */}
      {page === 'dashboard' && !session && (
        <Login
          onAuthenticated={handleAuthenticated}
          onNavigateSignup={() => setPage('signup')}
          onNavigateForgotPassword={() => setPage('forgot-password')}
        />
      )}
      {sessionExpiredNotice && (
        <div
          role="alert"
          className="fixed left-1/2 top-4 z-[100] -translate-x-1/2 rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-card-lg"
        >
          {sessionExpiredNotice}
        </div>
      )}
    </div>
  )
}

export default App