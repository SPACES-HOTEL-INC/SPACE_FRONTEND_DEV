import { useEffect, useState } from 'react'
import { AlertCircle, Clock, DollarSign, Loader2, Wallet } from 'lucide-react'
import { ApiError, fetchHostBookings, fetchHostProperties } from '../../lib/api'
import type { HostBooking } from '../../lib/api'

interface PayoutsProps {
  onSessionInvalid: () => void
}

interface PayoutData {
  availableBalance: number
  pendingBalance: number
  totalPaidRevenue: number
  paidBookings: HostBooking[]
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

function formatDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium' }).format(date)
}

export default function Payouts({ onSessionInvalid }: PayoutsProps) {
  const [data, setData] = useState<PayoutData>({
    availableBalance: 0,
    pendingBalance: 0,
    totalPaidRevenue: 0,
    paidBookings: [],
  })
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const loadPayoutData = async (showLoading: boolean) => {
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
            availableBalance: properties.reduce(
              (total, property) => total + sumBalance(property.balance),
              0,
            ),
            pendingBalance: properties.reduce(
              (total, property) => total + sumBalance(property.pending_balance),
              0,
            ),
            totalPaidRevenue: paidBookings.reduce(
              (total, booking) => total + sumBalance(booking.total_price),
              0,
            ),
            paidBookings,
          })
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          onSessionInvalid()
        }
        if (isMounted) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to load payout data.')
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') void loadPayoutData(false)
    }

    void loadPayoutData(true)
    const intervalId = window.setInterval(() => void loadPayoutData(false), 30_000)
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
    { id: 'available', label: 'Available Balance', value: formatNaira(data.availableBalance), icon: Wallet },
    { id: 'pending', label: 'Pending Balance', value: formatNaira(data.pendingBalance), icon: Clock },
    { id: 'revenue', label: 'Total Paid Revenue', value: formatNaira(data.totalPaidRevenue), icon: DollarSign },
  ]

  return (
    <section data-testid="payouts-panel">
      <div className="mb-6">
        <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Payouts</h2>
        <p className="mt-1 text-sm text-slate-500">Live property balances and paid booking records.</p>
      </div>

      {loading && (
        <p className="mb-4 flex items-center gap-2 text-sm text-slate-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Loading payout data...
        </p>
      )}
      {errorMessage && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-500" />
          <p>{errorMessage}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {metrics.map(({ id, label, value, icon: Icon }) => (
          <div
            key={id}
            className="rounded-2xl border border-line bg-white p-5 shadow-card sm:p-6"
            data-testid={`payout-widget-${id}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">{label}</span>
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-600/10 text-brand-600">
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-4 text-3xl font-extrabold tracking-tight text-ink" data-testid={`payout-value-${id}`}>
              {value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h3 className="text-base font-extrabold tracking-tight text-ink">Paid Bookings Ledger</h3>
          <p className="text-xs text-slate-500">Read-only records of paid and confirmed bookings.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3 sm:px-6">Booking ID / SPC</th>
                <th className="px-5 py-3">Guest</th>
                <th className="px-5 py-3">Property / Room</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 sm:pr-6">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.paidBookings.map((booking) => (
                <tr key={booking.id} data-testid={`paid-booking-row-${booking.id}`}>
                  <td className="px-5 py-4 sm:px-6">
                    <p className="font-semibold text-ink">{booking.id}</p>
                    <p className="text-xs text-slate-500">SPC {booking.spc_code || '—'}</p>
                  </td>
                  <td className="px-5 py-4 text-slate-700">{booking.guest_name || '—'}</td>
                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-700">{booking.property_name || '—'}</p>
                    <p className="text-xs text-slate-500">{booking.room_title || '—'}</p>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 font-semibold text-ink">
                    {formatNaira(sumBalance(booking.total_price))}
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                    {formatDate(booking.created_at || booking.check_in_date)}
                  </td>
                  <td className="px-5 py-4 sm:pr-6">
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                      Paid
                    </span>
                  </td>
                </tr>
              ))}
              {!loading && data.paidBookings.length === 0 && (
                <tr>
                  <td className="px-5 py-10 text-center text-sm text-slate-500 sm:px-6" colSpan={6}>
                    No paid bookings to display.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
