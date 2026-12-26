import { useMemo, useState, useEffect } from 'react'
import { Search, ChevronDown, LogIn, LogOut, CalendarRange, Inbox, MessageSquareText, X, Loader2 } from 'lucide-react'
import { cn } from '../../lib/ui'
import { BOOKING_STATUSES } from '../../data/mockData'
import type { Booking, BookingStatus } from '../../types'
import { checkInBooking, checkOutBooking, fetchHostBookings } from '../../lib/api'
import { mapHostBookingToBooking } from '../../lib/transforms'
import CustomSelect from '../ui/CustomSelect'
import BookingTimeline from './BookingTimeline'

interface BookingsProps {
  onNotify: (title: string, message: string) => void
  activeOnly?: boolean
  onClearActiveFilter?: () => void
}

const ACTIVE_BOOKING_STATUSES = new Set(['pending', 'confirmed', 'checked_in'])

function isCheckoutDue(checkOutDate?: string) {
  if (!checkOutDate) return false
  const checkoutDay = new Date(`${checkOutDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(checkoutDay.getTime())) return false

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return checkoutDay <= today
}

// Visual style per booking status.
const STATUS_STYLES: Record<BookingStatus, string> = {
  Pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Confirmed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  'Checked-In': 'bg-teal-50 text-teal-700 ring-teal-600/20',
  Completed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Cancelled: 'bg-red-50 text-red-600 ring-red-600/20',
  confirmed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  checked_in: 'bg-teal-50 text-teal-700 ring-teal-600/20',
  checked_out: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  cancelled: 'bg-red-50 text-red-600 ring-red-600/20',
}

function StatusBadge({
  status,
  id,
}: {
  status: BookingStatus
  id: string
}) {
  const normalizedStatus = String(status).toLowerCase().replace(/-/g, '_')
  const label =
    status === 'Checked-In' || normalizedStatus === 'checked_in'
      ? 'Checked In'
      : status === 'Pending' || normalizedStatus === 'pending'
        ? 'Pending Payment'
        : status === 'Confirmed' || normalizedStatus === 'confirmed' || normalizedStatus === 'paid'
          ? 'Paid'
          : status

  return (
    <span
      className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1', STATUS_STYLES[status])}
      data-testid={`booking-status-${id}`}
    >
      {label}
    </span>
  )
}

/**
 * Bookings — the reservation ledger + visual timeline.
 *
 * State flow:
 *  • `rows` holds every booking; `query` + `status` derive the filtered list.
 *  • Check-in and check-out actions are persisted through the bookings API.
 *  • `openRequest` tracks which guest's special-request popover is open
 *    (click the message badge to toggle; click again / elsewhere to close).
 *  • BookingTimeline (static) renders the weekly availability matrix below.
 */
export default function Bookings({ onNotify, activeOnly = false, onClearActiveFilter }: BookingsProps) {
  const [rows, setRows] = useState<Booking[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    const loadBookings = async (showLoading: boolean) => {
      if (showLoading) setLoading(true)
      setError(null)
      try {
        const items = await fetchHostBookings()
        if (!mounted) return
        const list = Array.isArray(items) ? items : []
        const mapped = list.map(mapHostBookingToBooking)
        setRows(mapped)
      } catch (err) {
        if (!mounted) return
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (mounted) setLoading(false)
      }
    }

    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') void loadBookings(false)
    }

    void loadBookings(true)
    const intervalId = window.setInterval(() => void loadBookings(false), 30_000)
    window.addEventListener('focus', refreshOnFocus)
    document.addEventListener('visibilitychange', refreshOnFocus)

    return () => {
      mounted = false
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshOnFocus)
      document.removeEventListener('visibilitychange', refreshOnFocus)
    }
  }, [])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'All' | BookingStatus>('All')
  const [openRequest, setOpenRequest] = useState<string | null>(null)
  const [checkInTarget, setCheckInTarget] = useState<Booking | null>(null)
  const [spcCode, setSpcCode] = useState('')
  const [checkInError, setCheckInError] = useState('')
  const [isCheckingIn, setIsCheckingIn] = useState(false)
  const [checkOutTarget, setCheckOutTarget] = useState<Booking | null>(null)
  const [checkOutError, setCheckOutError] = useState('')
  const [isCheckingOut, setIsCheckingOut] = useState(false)

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const guest = (r.guest || '').toLowerCase()
      const q = query.trim().toLowerCase()
      const code = (r.spcCode || '').toLowerCase()
      const bookingStatus = String(r.status || '').toLowerCase().replace(/-/g, '_')
      const statusMatches =
        (status === 'All' ||
          bookingStatus === String(status).toLowerCase().replace(/-/g, '_')) &&
        (!activeOnly || ACTIVE_BOOKING_STATUSES.has(bookingStatus))
      return (!q || guest.includes(q) || code.includes(q) || bookingStatus.includes(q)) && statusMatches
    })
  }, [rows, query, status, activeOnly])

  const openCheckIn = (booking: Booking) => {
    setCheckInTarget(booking)
    setSpcCode('')
    setCheckInError('')
  }

  const refreshBookings = async () => {
    try {
      const items = await fetchHostBookings()
      setRows(items.map(mapHostBookingToBooking))
      setError(null)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
    }
  }

  const handleCheckIn = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!checkInTarget) return

    setIsCheckingIn(true)
    setCheckInError('')
    try {
      await checkInBooking(checkInTarget.id, spcCode.trim().toUpperCase())
    } catch (error) {
      setCheckInError(error instanceof Error ? error.message : 'Unable to check in this guest.')
      setIsCheckingIn(false)
      return
    }

    const guestName = checkInTarget.guest
    setCheckInTarget(null)
    setSpcCode('')
    onNotify('Guest checked in successfully', `${guestName} is now Checked In`)
    setIsCheckingIn(false)
    await refreshBookings()
  }

  const handleCheckOut = async () => {
    if (!checkOutTarget) return

    setIsCheckingOut(true)
    setCheckOutError('')
    try {
      await checkOutBooking(checkOutTarget.id)
    } catch (error) {
      setCheckOutError(error instanceof Error ? error.message : 'Unable to check out this guest.')
      setIsCheckingOut(false)
      return
    }

    const guestName = checkOutTarget.guest
    setCheckOutTarget(null)
    onNotify('Guest checked out', `${guestName}'s stay is now Completed`)
    setIsCheckingOut(false)
    await refreshBookings()
  }

  return (
    <section data-testid="bookings-panel">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
          {activeOnly ? 'Active Bookings' : 'Bookings'}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {activeOnly ? 'Showing pending, confirmed, and checked-in bookings.' : 'Reservation ledger across all room types'}
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-white shadow-card">
        {/* Search & filter bar */}
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          {activeOnly && (
            <button
              type="button"
              onClick={onClearActiveFilter}
              className="inline-flex min-h-9 w-fit items-center rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:border-brand-300 hover:bg-brand-100"
              data-testid="show-all-bookings"
            >
              Show All Bookings
            </button>
          )}
          <div className="relative flex-1 sm:max-w-xs">
            {/* WCAG 3.3.2 accessible label for screen readers */}
            <label htmlFor="guest-search" className="sr-only">
              Search by SPC code, guest name, or status
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
            <input
              id="guest-search"
              type="text"
              aria-label="Search by SPC code, guest name, or status"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search SPC code, guest, or status…"
              className="w-full rounded-xl border border-line bg-canvas py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-slate-400 focus-ring"
              data-testid="bookings-search-input"
            />
          </div>

          <div className="relative">
            <label htmlFor="status-filter" className="sr-only">
              Filter by booking status
            </label>
            <CustomSelect
              id="status-filter"
              ariaLabel="Filter by booking status"
              dataTestId="bookings-status-filter"
              placeholder="All statuses"
              value={status}
              onChange={(nextStatus) => setStatus(nextStatus as 'All' | BookingStatus)}
              options={[
                { label: 'All statuses', value: 'All' },
                ...BOOKING_STATUSES.map((bookingStatus) => ({ label: bookingStatus, value: bookingStatus })),
              ]}
              className="sm:w-48"
            />
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
          </div>
        </div>

        {/* Column header — desktop */}
        <div className="hidden grid-cols-[1.5fr_1.4fr_1.6fr_1fr_auto] gap-4 border-b border-line px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 lg:grid">
          <span>Guest / Booking</span>
          <span>Property / Room</span>
          <span>Stay</span>
          <span>Status / Total</span>
          <span className="text-right">Action</span>
        </div>

        <div className="divide-y divide-line">
          {loading && (
            <div className="grid place-items-center py-16 text-center" data-testid="bookings-loading">
              <p className="text-sm text-slate-500">Loading bookings…</p>
            </div>
          )}

          {error && !loading && (
            <div className="grid place-items-center py-16 text-center" data-testid="bookings-error">
              <p className="text-sm font-semibold text-ink">Failed to load bookings</p>
              <p className="text-xs text-slate-500">{error}</p>
            </div>
          )}
          {filtered.map((b) => (
            <div
              key={b.id}
              className="grid grid-cols-1 gap-3 px-5 py-4 transition-colors hover:bg-slate-50/60 sm:px-6 lg:grid-cols-[1.5fr_1.4fr_1.6fr_1fr_auto] lg:items-center lg:gap-4"
              data-testid={`booking-row-${b.id}`}
            >
              {/* Guest + special request badge */}
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-brand-600/10 text-xs font-bold text-brand-700">
                  {b.initials}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-ink">{b.guest}</p>
                    <div className="relative flex-none">
                      <button
                        type="button"
                        title={b.specialRequest}
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenRequest((cur) => (cur === b.id ? null : b.id))
                        }}
                        className={cn(
                          'grid h-6 w-6 place-items-center rounded-full transition-colors',
                          openRequest === b.id ? 'bg-brand-600 text-white' : 'bg-brand-600/10 text-brand-600 hover:bg-brand-600/20',
                        )}
                        data-testid={`special-request-badge-${b.id}`}
                        aria-label="View special request"
                      >
                        <MessageSquareText className="h-3.5 w-3.5" />
                      </button>

                      {openRequest === b.id && (
                        <>
                          {/* click-away layer */}
                          <div className="fixed inset-0 z-20" onClick={() => setOpenRequest(null)} />
                          <div
                            className="fixed inset-x-4 bottom-4 z-30 animate-fade-in rounded-xl border border-line bg-white p-3.5 shadow-card-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-64"
                            data-testid={`special-request-popover-${b.id}`}
                          >
                            <p className="text-[11px] font-bold uppercase tracking-wide text-brand-600">Special request</p>
                            <p className="mt-1 text-sm leading-relaxed text-slate-600">{b.specialRequest}</p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">{b.guestEmail || 'Guest email unavailable'}</p>
                  <p className="text-xs text-slate-500">
                    {b.partySize ?? '—'} guests
                  </p>
                </div>
              </div>

              {/* Room type */}
              <div className="text-sm text-slate-700">
                <p className="font-semibold">{b.propertyName || 'Property unavailable'}</p>
                <p className="text-xs text-slate-500">{b.roomType || 'Room unavailable'}</p>
              </div>

              {/* Dates */}
              <div className="flex items-center gap-1.5 text-sm text-slate-600">
                <CalendarRange className="h-4 w-4 flex-none text-slate-400" />
                <span>
                  {b.checkIn} <span className="text-slate-400">→</span> {b.checkOut}
                  <span className="ml-1 text-xs text-slate-400">({b.nights} nights)</span>
                </span>
              </div>

              {/* Status */}
              <div>
                <StatusBadge status={b.status} id={b.id} />
                <p className="mt-1 text-xs font-semibold text-slate-700">
                  {b.amount == null ? 'Total —' : `Total ₦${b.amount.toLocaleString()}`}
                </p>
                {b.checkedInAt && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Checked in {new Date(b.checkedInAt).toLocaleString()}
                  </p>
                )}
              </div>

              {/* Action */}
              <div className="lg:text-right">
                {['confirmed', 'paid'].includes(String(b.status).toLowerCase().replace(/-/g, '_')) && !b.checkedInAt && (
                  <button
                    onClick={() => openCheckIn(b)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-600/25 active:scale-[0.98] lg:w-auto"
                    data-testid={`booking-checkin-button-${b.id}`}
                  >
                    <LogIn className="h-4 w-4" /> Check In
                  </button>
                )}
                {(String(b.status).toLowerCase().replace(/-/g, '_') === 'checked_in' || Boolean(b.checkedInAt)) &&
                  !['completed', 'checked_out', 'cancelled'].includes(String(b.status).toLowerCase().replace(/-/g, '_')) && (
                  <button
                    onClick={() => {
                      setCheckOutTarget(b)
                      setCheckOutError('')
                    }}
                    className={cn(
                      'inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-all duration-200 focus:outline-none focus:ring-4 active:scale-[0.98] lg:w-auto',
                      isCheckoutDue(b.checkOutDate)
                        ? 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600 focus:ring-amber-500/25'
                        : 'border-brand-600 bg-white text-brand-700 hover:bg-brand-50 focus:ring-brand-600/20',
                    )}
                    data-testid={`booking-checkout-button-${b.id}`}
                  >
                    <LogOut className="h-4 w-4" /> Check Out
                  </button>
                )}
                {String(b.status).toLowerCase() === 'pending' && (
                  <span className="text-xs font-medium text-slate-400">Awaiting Payment</span>
                )}
                {['completed', 'checked_out', 'cancelled'].includes(String(b.status).toLowerCase().replace(/-/g, '_')) && (
                  <span className="text-sm text-slate-300">—</span>
                )}
              </div>
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="grid place-items-center py-16 text-center" data-testid="bookings-empty">
              <Inbox className="h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-ink">No bookings match your filters</p>
              <p className="text-xs text-slate-500">Try a different name or status.</p>
            </div>
          )}
        </div>
      </div>

      {/* Visual weekly availability timeline */}
      <BookingTimeline />

      {checkInTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="check-in-title"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-card-lg"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 id="check-in-title" className="text-lg font-bold text-ink">Check In Guest</h3>
                <p className="mt-1 text-sm text-slate-500">{checkInTarget.guest}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {checkInTarget.roomType || 'Room unavailable'} · {checkInTarget.propertyName || 'Property unavailable'}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {checkInTarget.checkIn || '—'} → {checkInTarget.checkOut || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckInTarget(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Close check-in dialog"
                disabled={isCheckingIn}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCheckIn} className="mt-5 space-y-4">
              <label htmlFor="check-in-spc-code" className="block text-sm font-semibold text-slate-700">
                Guest SPC code
              </label>
              <input
                id="check-in-spc-code"
                autoFocus
                required
                autoComplete="off"
                value={spcCode}
                onChange={(event) => setSpcCode(event.target.value)}
                className="w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus-ring"
                placeholder="Enter the code presented by the guest"
              />
              {checkInError && (
                <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">
                  {checkInError}
                </p>
              )}
              <button
                type="submit"
                disabled={isCheckingIn || !spcCode.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCheckingIn && <Loader2 className="h-4 w-4 animate-spin" />}
                {isCheckingIn ? 'Checking in…' : 'Confirm Check-In'}
              </button>
            </form>
          </section>
        </div>
      )}

      {checkOutTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="check-out-title"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-card-lg"
          >
            <h3 id="check-out-title" className="text-lg font-bold text-ink">Confirm guest check-out</h3>
            <p className="mt-2 text-sm text-slate-600">
              Confirm guest check-out and mark stay as Completed?
            </p>
            <p className="mt-2 text-sm font-semibold text-ink">{checkOutTarget.guest}</p>
            {checkOutError && (
              <p className="mt-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">
                {checkOutError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCheckOutTarget(null)}
                disabled={isCheckingOut}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCheckOut()}
                disabled={isCheckingOut}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCheckingOut && <Loader2 className="h-4 w-4 animate-spin" />}
                {isCheckingOut ? 'Checking out…' : 'Confirm Check-Out'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}