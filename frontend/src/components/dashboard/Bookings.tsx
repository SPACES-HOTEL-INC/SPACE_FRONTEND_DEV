import { useMemo, useState, useEffect } from 'react'
import { Search, ChevronDown, LogIn, LogOut, CalendarRange, Inbox, X, Loader2, Eye, MessageSquareText } from 'lucide-react'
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

function displayDate(value?: string) {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function formatCompactStayRange(checkIn?: string, checkOut?: string) {
  if (!checkIn || !checkOut) return `${displayDate(checkIn)} → ${displayDate(checkOut)}`

  const startDate = new Date(`${checkIn.slice(0, 10)}T00:00:00`)
  const endDate = new Date(`${checkOut.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return `${displayDate(checkIn)} → ${displayDate(checkOut)}`
  }

  const startOptions: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  if (startDate.getFullYear() !== endDate.getFullYear()) startOptions.year = 'numeric'
  const endOptions: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }
  const start = new Intl.DateTimeFormat('en', startOptions).format(startDate)
  const end = new Intl.DateTimeFormat('en', endOptions).format(endDate)
  return `${start} → ${end}`
}

function humanizeStatus(value?: string) {
  const normalized = String(value || '').toLowerCase().replace(/[_-]+/g, ' ').trim()
  if (!normalized) return 'Unknown'
  return normalized.replace(/\b\w/g, (character) => character.toUpperCase())
}

function formatCheckInTimestamp(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatNaira(value?: number) {
  return value == null ? '—' : `₦${value.toLocaleString('en-NG')}`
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
  const [detailTarget, setDetailTarget] = useState<Booking | null>(null)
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
      const searchableFields = [
        guest,
        (r.guestEmail || '').toLowerCase(),
        (r.propertyName || '').toLowerCase(),
        (r.roomType || '').toLowerCase(),
        bookingStatus,
        code,
      ]
      return (!q || searchableFields.some((field) => field.includes(q))) && statusMatches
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
    let updatedBooking
    try {
      updatedBooking = await checkInBooking(checkInTarget.id, spcCode.trim().toUpperCase())
    } catch (error) {
      setCheckInError(error instanceof Error ? error.message : 'Unable to check in this guest.')
      setIsCheckingIn(false)
      return
    }

    const updatedRow = mapHostBookingToBooking(updatedBooking)
    const guestName = checkInTarget.guest
    setRows((currentRows) => currentRows.map((row) => row.id === updatedRow.id ? updatedRow : row))
    setCheckInTarget(null)
    setSpcCode('')
    onNotify('Guest checked in successfully', `${guestName} is now Checked In`)
    setIsCheckingIn(false)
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

      <div className="min-w-0 max-w-full rounded-2xl border border-line bg-white shadow-card">
        {/* Search & filter bar */}
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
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
              Search guest, email, property, room, or status
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
            <input
              id="guest-search"
              type="text"
              aria-label="Search guest, email, property, room, or status"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guest, email, property, room…"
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

        <div className="max-w-full overflow-x-auto">
        <table className="w-full min-w-[900px] table-fixed divide-y divide-line">
          <colgroup>
            <col className="w-[24%]" />
            <col className="w-[22%]" />
            <col className="w-[21%]" />
            <col className="w-[16%]" />
            <col className="w-[17%]" />
          </colgroup>
          <thead className="border-b border-line bg-slate-50/70 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3 sm:px-6">Guest / Booking</th>
              <th className="px-4 py-3 sm:px-6">Property / Room</th>
              <th className="px-4 py-3 sm:px-6">Stay</th>
              <th className="px-4 py-3 sm:px-6">Status / Total</th>
              <th className="px-4 py-3 text-right sm:px-6">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
          {loading && (
            <tr data-testid="bookings-loading"><td colSpan={5} className="py-16 text-center text-sm text-slate-500">Loading bookings…</td></tr>
          )}

          {error && !loading && (
            <tr data-testid="bookings-error"><td colSpan={5} className="py-16 text-center">
              <p className="text-sm font-semibold text-ink">Failed to load bookings</p>
              <p className="text-xs text-slate-500">{error}</p>
            </td></tr>
          )}
          {filtered.map((b) => (
            <tr key={b.id} className="transition-colors hover:bg-slate-50/60" data-testid={`booking-row-${b.id}`}>
              <td className="px-4 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-600/10 text-[11px] font-bold text-brand-700">
                    {b.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1">
                      <p className="truncate text-sm font-semibold text-ink" title={b.guestName || b.guest || ''}>{b.guestName || b.guest || '—'}</p>
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          title={b.specialRequest || 'View special request'}
                          onClick={() => setOpenRequest((current) => current === b.id ? null : b.id)}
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
                            <div className="fixed inset-0 z-20" onClick={() => setOpenRequest(null)} />
                            <div
                              className="fixed inset-x-4 bottom-4 z-30 animate-fade-in rounded-xl border border-line bg-white p-3.5 shadow-card-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-64"
                              data-testid={`special-request-popover-${b.id}`}
                            >
                              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-600">Special request</p>
                              <p className="mt-1 text-sm leading-relaxed text-slate-600">{b.specialRequest || 'No special request provided.'}</p>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500" title={b.guestEmail || ''}>{b.guestEmail || '—'}</p>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {b.guestCount ?? b.partySize ?? 0} {(b.guestCount ?? b.partySize ?? 0) === 1 ? 'guest' : 'guests'}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-4 sm:px-6">
                <p className="truncate text-sm font-semibold text-slate-800" title={b.propertyName || ''}>{b.propertyName || '—'}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500" title={b.roomType || ''}>{b.roomType || '—'}</p>
              </td>
              <td className="px-4 py-4 sm:px-6">
                <p className="flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-700" title={formatCompactStayRange(b.checkInDate, b.checkOutDateRaw)}>
                  <CalendarRange className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1 truncate">{formatCompactStayRange(b.checkInDate, b.checkOutDateRaw)}</span>
                </p>
                <p className="mt-1 text-xs text-slate-500">{b.nights ?? 0} {(b.nights ?? 0) === 1 ? 'night' : 'nights'}</p>
              </td>
              <td className="px-4 py-4 sm:px-6">
                <StatusBadge status={b.status} id={b.id} />
                {b.paymentStatus && <p className="mt-1 truncate text-[11px] capitalize text-slate-500" title={b.paymentStatus}>{b.paymentStatus.replace(/_/g, ' ')}</p>}
                <p className="mt-1 truncate text-xs font-semibold text-slate-800" title={formatNaira(b.totalPrice ?? b.amount)}>Total {formatNaira(b.totalPrice ?? b.amount)}</p>
                {b.checkedInAt && (
                  <p className="mt-1 truncate text-[11px] text-slate-500" title={new Date(b.checkedInAt).toLocaleString()}>
                    Checked in {new Date(b.checkedInAt).toLocaleString()}
                  </p>
                )}
              </td>
              <td className="px-4 py-4 sm:px-6">
                <div className="flex flex-col items-stretch justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailTarget(b)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    data-testid={`booking-view-button-${b.id}`}
                  >
                    <Eye className="h-3.5 w-3.5" /> View
                  </button>
                  {['confirmed', 'paid'].includes(String(b.status).toLowerCase().replace(/-/g, '_')) && !b.checkedInAt && (
                    <button
                      onClick={() => openCheckIn(b)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-600/25"
                      data-testid={`booking-checkin-button-${b.id}`}
                    >
                      <LogIn className="h-3.5 w-3.5" /> Check In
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
                        'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition',
                        isCheckoutDue(b.checkOutDate)
                          ? 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600'
                          : 'border-brand-600 bg-white text-brand-700 hover:bg-brand-50',
                      )}
                      data-testid={`booking-checkout-button-${b.id}`}
                    >
                      <LogOut className="h-3.5 w-3.5" /> Check Out
                    </button>
                  )}
                  {String(b.status).toLowerCase() === 'pending' && (
                    <span className="text-center text-[11px] font-medium text-slate-400">Awaiting Payment</span>
                  )}
                </div>
              </td>
            </tr>
          ))}

          {!loading && !error && filtered.length === 0 && (
            <tr data-testid="bookings-empty"><td colSpan={5} className="py-16 text-center">
              <Inbox className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-ink">No bookings match your filters</p>
              <p className="text-xs text-slate-500">Try a different name or status.</p>
            </td></tr>
          )}
          </tbody>
        </table>
        </div>
      </div>

      {/* Visual weekly availability timeline */}
      <BookingTimeline />

      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailTarget(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-details-title"
            className="flex h-full w-full max-w-xl flex-col overflow-hidden bg-white shadow-card-lg"
          >
            <header className="flex shrink-0 items-start justify-between border-b border-line px-5 py-5 sm:px-7">
              <div className="min-w-0">
                <h3 id="booking-details-title" className="truncate text-xl font-bold text-ink">
                  {detailTarget.guestName || detailTarget.guest || 'Guest'}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {detailTarget.reference ? `Booking reference · ${detailTarget.reference}` : 'Reservation details'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Close booking details"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-7">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-line bg-slate-50 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Booking status</p>
                  <span className={cn(
                    'mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1',
                    STATUS_STYLES[detailTarget.status],
                  )}>
                    {humanizeStatus(detailTarget.apiStatus || detailTarget.status)}
                  </span>
                  {detailTarget.paymentStatus && (
                    <p className="mt-2 text-xs text-slate-500">Payment · {humanizeStatus(detailTarget.paymentStatus)}</p>
                  )}
                </div>
                <div className="rounded-2xl border border-line bg-slate-50 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Total price</p>
                  <p className="mt-2 text-lg font-bold text-ink">{formatNaira(detailTarget.totalPrice ?? detailTarget.amount)}</p>
                </div>
              </div>

              <section className="border-b border-line pb-5">
                <h4 className="text-sm font-bold text-ink">Guest</h4>
                <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Full Name</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-slate-800">{detailTarget.guestName || detailTarget.guest || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Email Address</dt>
                    <dd className="mt-1 break-all text-sm font-semibold text-slate-800">{detailTarget.guestEmail || '—'}</dd>
                  </div>
                </dl>
              </section>

              <section className="border-b border-line pb-5">
                <h4 className="text-sm font-bold text-ink">Stay Details</h4>
                <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Property</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-slate-800">{detailTarget.propertyName || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Room Type</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-slate-800">{detailTarget.roomTypeName || detailTarget.roomType || '—'}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-medium text-slate-500">Check-in → Check-out</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-800">
                      {displayDate(detailTarget.checkInDate)} <span className="text-slate-400">→</span> {displayDate(detailTarget.checkOutDateRaw)}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-medium text-slate-500">Duration &amp; Guests</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-800">
                      {detailTarget.nights ?? 0} {(detailTarget.nights ?? 0) === 1 ? 'night' : 'nights'}
                      {' · '}
                      {detailTarget.guestCount ?? detailTarget.partySize ?? 0} {(detailTarget.guestCount ?? detailTarget.partySize ?? 0) === 1 ? 'guest' : 'guests'}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="pb-1">
                <h4 className="text-sm font-bold text-ink">Check-in Status</h4>
                {detailTarget.checkedInAt ? (
                  <p className="mt-2 text-sm text-slate-700">Checked in: {formatCheckInTimestamp(detailTarget.checkedInAt)}</p>
                ) : (
                  <span className="mt-2 inline-flex rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                    Not checked in yet
                  </span>
                )}
              </section>
            </div>
            <footer className="sticky bottom-0 flex shrink-0 flex-col gap-2 border-t border-line bg-white px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
              {['confirmed', 'paid'].includes(String(detailTarget.apiStatus || detailTarget.status).toLowerCase().replace(/-/g, '_')) && !detailTarget.checkedInAt && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailTarget
                    setDetailTarget(null)
                    openCheckIn(target)
                  }}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
                  data-testid={`booking-details-checkin-${detailTarget.id}`}
                >
                  <LogIn className="h-4 w-4" /> Check In
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Close
              </button>
            </footer>
          </section>
        </div>
      )}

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