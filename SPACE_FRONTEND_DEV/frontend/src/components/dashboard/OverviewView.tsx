import { useState, useEffect } from 'react'
import { Home, Calendar, DollarSign, Wallet, Clock, Loader2, AlertCircle } from 'lucide-react'
import { ApiError, fetchHostBookings, fetchHostProperties } from '../../lib/api'

interface OverviewData {
  totalPaidRevenue: number
  availableBalance: number
  pendingBalance: number
  totalProperties: number
  activeBookings: number
}

interface Props {
  onSessionInvalid: () => void
}

const PAID_STATUSES = new Set(['paid', 'confirmed', 'checked_in'])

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

export default function Overview({ onSessionInvalid }: Props) {
  const [data, setData] = useState<OverviewData>({
    totalPaidRevenue: 0,
    availableBalance: 0,
    pendingBalance: 0,
    totalProperties: 0,
    activeBookings: 0,
  })
  const [loading, setLoading] = useState(true)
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

        if (isMounted) {
          setData({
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
            activeBookings: bookings.filter((booking) =>
              ['pending', 'confirmed'].includes(booking.status.toLowerCase()),
            ).length,
          })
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

    void fetchOverviewData(true)
    const intervalId = window.setInterval(() => void fetchOverviewData(false), 30_000)
    window.addEventListener('focus', refreshOnFocus)
    document.addEventListener('visibilitychange', refreshOnFocus)
    return () => {
      isMounted = false
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshOnFocus)
      document.removeEventListener('visibilitychange', refreshOnFocus)
    }
  }, [onSessionInvalid])

  const metrics = [
    { label: 'Available Balance', value: formatNaira(data.availableBalance), icon: Wallet },
    { label: 'Pending Balance', value: formatNaira(data.pendingBalance), icon: Clock },
    { label: 'Total Paid Revenue', value: formatNaira(data.totalPaidRevenue), icon: DollarSign },
    { label: 'Active Bookings', value: data.activeBookings, icon: Calendar },
    { label: 'Properties', value: data.totalProperties, icon: Home },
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
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-xl border border-line bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-500">{label}</h3>
              <Icon className="h-5 w-5 text-brand-600" />
            </div>
            <p className="mt-2 text-3xl font-bold text-ink">{value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
