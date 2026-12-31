import { useState, useEffect } from 'react'
import { Home, Calendar, DollarSign, Wallet, Clock, Loader2, AlertCircle } from 'lucide-react'
import { ApiError, fetchHostBookings, fetchHostProperties } from '../../lib/api'

interface OverviewData {
  totalPaidRevenue: number
  availableBalance: number
  pendingBalance: number
  totalProperties: number
  activeBookings: number
  hasCheckedInBookings: boolean
}

interface Props {
  cacheKey: string | null
  onSessionInvalid: () => void
  onShortcut: (shortcut: OverviewShortcut) => void
}

const EMPTY_OVERVIEW_DATA: OverviewData = {
  totalPaidRevenue: 0,
  availableBalance: 0,
  pendingBalance: 0,
  totalProperties: 0,
  activeBookings: 0,
  hasCheckedInBookings: false,
}

function isOverviewData(value: unknown): value is OverviewData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false

  const data = value as Record<string, unknown>
  return (
    typeof data.totalPaidRevenue === 'number' &&
    Number.isFinite(data.totalPaidRevenue) &&
    typeof data.availableBalance === 'number' &&
    Number.isFinite(data.availableBalance) &&
    typeof data.pendingBalance === 'number' &&
    Number.isFinite(data.pendingBalance) &&
    typeof data.totalProperties === 'number' &&
    Number.isFinite(data.totalProperties) &&
    typeof data.activeBookings === 'number' &&
    Number.isFinite(data.activeBookings) &&
    typeof data.hasCheckedInBookings === 'boolean'
  )
}

function readCachedOverview(cacheKey: string | null): OverviewData | null {
  if (!cacheKey) return null

  try {
    const cached: unknown = JSON.parse(window.localStorage.getItem(cacheKey) || 'null')
    if (!cached || typeof cached !== 'object' || Array.isArray(cached)) return null

    const snapshot = cached as { version?: unknown; data?: unknown }
    return snapshot.version === 1 && isOverviewData(snapshot.data) ? snapshot.data : null
  } catch (error) {
    console.error('Unable to read cached overview data:', error)
    return null
  }
}

function cacheOverview(cacheKey: string | null, data: OverviewData) {
  if (!cacheKey) return

  try {
    window.localStorage.setItem(cacheKey, JSON.stringify({ version: 1, data }))
  } catch (error) {
    console.error('Unable to cache overview data:', error)
  }
}

export type OverviewShortcut =
  | 'available-balance'
  | 'pending-balance'
  | 'paid-revenue'
  | 'active-bookings'
  | 'properties'

const PAID_STATUSES = new Set(['paid', 'confirmed', 'checked_in'])
const ACTIVE_BOOKING_STATUSES = new Set(['pending', 'confirmed', 'checked_in'])

function sumBalance(value: number | string | null | undefined) {
  const amount = Number(value || 0)
  return Number.isFinite(amount) ? amount : 0
}

function formatNaira(amount: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount)
}

export default function Overview({ cacheKey, onSessionInvalid, onShortcut }: Props) {
  const [cachedData] = useState(() => readCachedOverview(cacheKey))
  const [data, setData] = useState<OverviewData>(cachedData || EMPTY_OVERVIEW_DATA)
  const [loading, setLoading] = useState(!cachedData)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const fetchOverviewData = async (showLoading: boolean) => {
      if (showLoading) setLoading(true)
      setErrorMessage(null)

      try {
        const [bookings, properties] = await Promise.all([
          fetchHostBookings(),
          fetchHostProperties(),
        ])
        const paidBookings = bookings.filter((booking) =>
          PAID_STATUSES.has(booking.status.toLowerCase().replace(/-/g, '_')),
        )
        const normalizedBookingStatuses = bookings.map((booking) =>
          booking.status.toLowerCase().replace(/-/g, '_'),
        )

        const nextData: OverviewData = {
          totalPaidRevenue: paidBookings.reduce(
            (total, booking) => total + sumBalance(booking.total_price),
            0,
          ),
          availableBalance: properties.reduce(
            (total, property) => total + sumBalance(property.balance),
            0,
          ),
          pendingBalance: properties.reduce(
            (total, property) => total + sumBalance(property.pending_balance),
            0,
          ),
          totalProperties: properties.length,
          activeBookings: normalizedBookingStatuses.filter((status) =>
            ACTIVE_BOOKING_STATUSES.has(status),
          ).length,
          hasCheckedInBookings: normalizedBookingStatuses.includes('checked_in'),
        }
        if (isMounted) {
          setData(nextData)
          cacheOverview(cacheKey, nextData)
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          onSessionInvalid()
        }
        if (isMounted) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to load overview data.',
          )
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') void fetchOverviewData(false)
    }

    void fetchOverviewData(!cachedData)
    const intervalId = window.setInterval(() => void fetchOverviewData(false), 30_000)
    window.addEventListener('focus', refreshOnFocus)
    document.addEventListener('visibilitychange', refreshOnFocus)
    return () => {
      isMounted = false
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshOnFocus)
      document.removeEventListener('visibilitychange', refreshOnFocus)
    }
  }, [cacheKey, cachedData, onSessionInvalid])

  const metrics: {
    label: string
    value: string | number
    icon: typeof Home
    shortcut: OverviewShortcut
  }[] = [
    { label: 'Available Balance', value: formatNaira(data.availableBalance), icon: Wallet, shortcut: 'available-balance' },
    { label: 'Pending Balance', value: formatNaira(data.pendingBalance), icon: Clock, shortcut: 'pending-balance' },
    { label: 'Total Paid Revenue', value: formatNaira(data.totalPaidRevenue), icon: DollarSign, shortcut: 'paid-revenue' },
    { label: 'Active Bookings', value: data.activeBookings, icon: Calendar, shortcut: 'active-bookings' },
    { label: 'Properties', value: data.totalProperties, icon: Home, shortcut: 'properties' },
  ]

  return (
    <div className="space-y-6 animate-rise">
      <header>
        <h2 className="text-2xl font-bold tracking-tight text-ink">Dashboard Overview</h2>
        <p className="text-sm text-slate-500">Live balances and booking activity across your properties.</p>
        {loading && (
          <p className="mt-2 flex items-center gap-2 text-sm text-slate-500" role="status">
            <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
            Loading overview data...
          </p>
        )}
      </header>

      {errorMessage && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-500" />
          <p>{errorMessage}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(({ label, value, icon: Icon, shortcut }) => (
          <button
            key={label}
            type="button"
            onClick={() => onShortcut(shortcut)}
            aria-label={`View ${label}`}
            className="group cursor-pointer rounded-xl border border-line bg-white p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 sm:p-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-medium text-slate-500">{label}</h3>
                {label === 'Active Bookings' && data.hasCheckedInBookings && (
                  <span
                    className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100"
                    role="img"
                    aria-label="A client is currently checked in"
                    title="A client is currently checked in"
                    data-testid="active-bookings-occupied-indicator"
                  />
                )}
              </div>
              <Icon className="h-5 w-5 text-brand-600" />
            </div>
            <p className="mt-2 text-3xl font-bold text-ink">{value}</p>
            <span className="mt-3 inline-block text-xs font-semibold text-brand-700 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              View →
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
