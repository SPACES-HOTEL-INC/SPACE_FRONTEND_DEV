import { FormEvent, useEffect, useState } from 'react'
import { AlertCircle, Clock, DollarSign, Loader2, Wallet, X } from 'lucide-react'
import { ApiError, fetchHostBookings, fetchHostProperties, fetchWithAuth } from '../../lib/api'
import type { HostBooking } from '../../lib/api'
import { BANK_OPTIONS } from '../../data/mockData'

interface PayoutsProps {
  onSessionInvalid: () => void
  onNotify?: (title: string, message: string) => void
  focusTarget?: 'available' | 'pending' | 'revenue' | null
  onFocusComplete?: () => void
}

interface PayoutData {
  availableBalance: number
  pendingBalance: number
  totalPaidRevenue: number
  paidBookings: HostBooking[]
}

interface WithdrawalRequest {
  id: string
  date: string
  amount: number
  reference: string
  bankName: string
  accountNumber: string
  accountName: string
  status: 'Pending Processing'
}

interface SavedPayoutDetails {
  bankName?: string
  bank_name?: string
  accountNumber?: string
  account_number?: string
  accountName?: string
  account_name?: string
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

export default function Payouts({
  onSessionInvalid,
  onNotify,
  focusTarget = null,
  onFocusComplete,
}: PayoutsProps) {
  const [data, setData] = useState<PayoutData>({
    availableBalance: 0,
    pendingBalance: 0,
    totalPaidRevenue: 0,
    paidBookings: [],
  })
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [payoutSettingsNotice, setPayoutSettingsNotice] = useState<string | null>(null)
  const [highlightedTarget, setHighlightedTarget] = useState<typeof focusTarget>(null)
  const [isWithdrawalOpen, setIsWithdrawalOpen] = useState(false)
  const [withdrawalAmount, setWithdrawalAmount] = useState('')
  const [bankName, setBankName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [withdrawalHistory, setWithdrawalHistory] = useState<WithdrawalRequest[]>(() => {
    try {
      const saved = localStorage.getItem('payoutWithdrawalHistory')
      const parsed = saved ? JSON.parse(saved) : []
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    let isMounted = true

    const loadSavedPayoutDetails = async () => {
      let savedDetails: SavedPayoutDetails | null = null

      try {
        const raw = localStorage.getItem('payoutDetails')
        if (raw) savedDetails = JSON.parse(raw)
      } catch {
        savedDetails = null
      }

      try {
        const response = await fetchWithAuth('/api/v1/settings/payout')
        if (response && typeof response === 'object') {
          const details = (response as { data?: SavedPayoutDetails }).data || response
          savedDetails = { ...savedDetails, ...(details as SavedPayoutDetails) }
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) onSessionInvalid()
        else if (error instanceof ApiError && error.status === 404) {
          setPayoutSettingsNotice(
            'Payout settings are not available from the server yet. Saved bank details are loaded from this browser only.',
          )
        } else {
          setPayoutSettingsNotice(
            'Saved payout details could not be loaded from the server. Details saved in this browser remain available.',
          )
        }
      }

      if (!isMounted || !savedDetails) return
      setBankName((current) => current || savedDetails?.bankName || savedDetails?.bank_name || '')
      setAccountNumber((current) => current || savedDetails?.accountNumber || savedDetails?.account_number || '')
      setAccountName((current) => current || savedDetails?.accountName || savedDetails?.account_name || '')
    }

    void loadSavedPayoutDetails()
    return () => {
      isMounted = false
    }
  }, [onSessionInvalid])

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

  useEffect(() => {
    if (!isWithdrawalOpen) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsWithdrawalOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isWithdrawalOpen])

  useEffect(() => {
    if (!focusTarget) return

    const targetId = {
      available: 'payout-available-section',
      pending: 'payout-pending-card',
      revenue: 'paid-bookings-ledger',
    }[focusTarget]
    const frameId = window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId)
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setHighlightedTarget(focusTarget)
      }
      onFocusComplete?.()
    })

    return () => window.cancelAnimationFrame(frameId)
  }, [focusTarget, onFocusComplete])

  useEffect(() => {
    if (!highlightedTarget) return
    const timeoutId = window.setTimeout(() => setHighlightedTarget(null), 1800)
    return () => window.clearTimeout(timeoutId)
  }, [highlightedTarget])

  const closeWithdrawalModal = () => {
    setIsWithdrawalOpen(false)
    setFormError(null)
  }

  const handleWithdrawalSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const amount = Number(withdrawalAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Enter a withdrawal amount greater than ₦0.')
      return
    }
    if (amount > data.availableBalance) {
      setFormError('Withdrawal amount cannot exceed your available balance.')
      return
    }
    if (!bankName) {
      setFormError('Select a bank name.')
      return
    }
    if (!/^\d{10}$/.test(accountNumber)) {
      setFormError('Account number must be exactly 10 digits.')
      return
    }
    if (!accountName.trim()) {
      setFormError('Enter the account name.')
      return
    }

    const now = new Date()
    const request: WithdrawalRequest = {
      id: `withdrawal-${now.getTime()}`,
      date: new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium' }).format(now),
      amount,
      reference: `WD-${now.getTime().toString().slice(-8)}`,
      bankName,
      accountNumber,
      accountName: accountName.trim(),
      status: 'Pending Processing',
    }

    setWithdrawalHistory((current) => {
      const next = [request, ...current]
      localStorage.setItem('payoutWithdrawalHistory', JSON.stringify(next))
      return next
    })
    localStorage.setItem('payoutDetails', JSON.stringify({
      bankName,
      accountNumber,
      accountName: accountName.trim(),
    }))
    setWithdrawalAmount('')
    setFormError(null)
    setIsWithdrawalOpen(false)
    onNotify?.(
      'Withdrawal Request',
      'Withdrawal request submitted. Payouts are processed to your designated bank account.',
    )
  }

  const metrics = [
    { id: 'available', label: 'Available Balance', value: formatNaira(data.availableBalance), icon: Wallet },
    { id: 'pending', label: 'Pending Balance', value: formatNaira(data.pendingBalance), icon: Clock },
    { id: 'revenue', label: 'Total Paid Revenue', value: formatNaira(data.totalPaidRevenue), icon: DollarSign },
  ]
  const numericWithdrawalAmount = Number(withdrawalAmount)
  const hasValidWithdrawalAmount =
    Number.isFinite(numericWithdrawalAmount) &&
    numericWithdrawalAmount > 0 &&
    numericWithdrawalAmount <= data.availableBalance
  const isWithdrawalSubmitDisabled =
    data.availableBalance <= 0 ||
    !hasValidWithdrawalAmount ||
    !bankName ||
    !/^\d{10}$/.test(accountNumber) ||
    !accountName.trim()

  return (
    <section data-testid="payouts-panel">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Payouts</h2>
          <p className="mt-1 text-sm text-slate-500">Live property balances and paid booking records.</p>
        </div>
        <button
          type="button"
          onClick={() => setIsWithdrawalOpen(true)}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          data-testid="request-withdrawal-button"
        >
          Request Withdrawal
        </button>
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
      {payoutSettingsNotice && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800" role="status">
          {payoutSettingsNotice}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {metrics.map(({ id, label, value, icon: Icon }) => (
          <div
            key={id}
            id={id === 'pending' ? 'payout-pending-card' : undefined}
            className={`rounded-2xl border bg-white p-5 shadow-card transition-all duration-300 sm:p-6 ${
              highlightedTarget === 'pending'
                ? 'border-brand-300 ring-2 ring-brand-200 shadow-lg'
                : 'border-line'
            }`}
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

      <div
        id="payout-available-section"
        className={`mt-6 rounded-2xl border bg-white p-5 shadow-card transition-all duration-300 sm:p-6 ${
          highlightedTarget === 'available'
            ? 'border-brand-300 ring-2 ring-brand-200 shadow-lg'
            : 'border-line'
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">Available for withdrawal</p>
            <p className="mt-1 text-2xl font-extrabold text-ink" data-testid="withdrawal-available-balance">
              {formatNaira(data.availableBalance)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsWithdrawalOpen(true)}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-brand-600 px-4 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
            data-testid="withdraw-funds-button"
          >
            Withdraw Funds
          </button>
        </div>
        {data.availableBalance <= 0 && (
          <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800" role="note">
            Funds move from Pending Balance to Available Balance after guest check-in/settlement.
          </p>
        )}
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-white shadow-card" data-testid="payout-history">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h3 className="text-base font-extrabold tracking-tight text-ink">Withdrawal History</h3>
          <p className="text-xs text-slate-500">Recent withdrawal requests and processing status.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="border-b border-line bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3 sm:px-6">Reference</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Destination</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 sm:pr-6">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {withdrawalHistory.map((request) => (
                <tr key={request.id}>
                  <td className="px-5 py-4 font-semibold text-ink sm:px-6">{request.reference}</td>
                  <td className="px-5 py-4 font-semibold text-ink">{formatNaira(request.amount)}</td>
                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-700">{request.bankName}</p>
                    <p className="text-xs text-slate-500">{request.accountNumber}</p>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate-600">{request.date}</td>
                  <td className="px-5 py-4 sm:pr-6">
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/20">
                      Pending Processing
                    </span>
                  </td>
                </tr>
              ))}
              {withdrawalHistory.length === 0 && (
                <tr>
                  <td className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6" colSpan={5}>
                    No withdrawal requests yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div
        id="paid-bookings-ledger"
        className={`mt-6 overflow-hidden rounded-2xl border bg-white shadow-card transition-all duration-300 ${
          highlightedTarget === 'revenue'
            ? 'border-brand-300 ring-2 ring-brand-200 shadow-lg'
            : 'border-line'
        }`}
      >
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

      {isWithdrawalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          role="presentation"
          data-testid="withdrawal-modal"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Close withdrawal modal"
            onClick={closeWithdrawalModal}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="withdrawal-modal-title"
            className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between border-b border-line pb-4">
              <div>
                <h3 id="withdrawal-modal-title" className="text-lg font-extrabold text-ink">
                  Request Withdrawal
                </h3>
                <p className="mt-1 text-sm text-slate-500">Withdraw available funds to your bank account.</p>
              </div>
              <button
                type="button"
                onClick={closeWithdrawalModal}
                className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleWithdrawalSubmit} className="mt-5 space-y-4">
              <div className="rounded-xl border border-brand-100 bg-brand-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Available Balance</p>
                <p className="mt-1 text-xl font-extrabold text-ink">{formatNaira(data.availableBalance)}</p>
              </div>

              {data.availableBalance <= 0 && (
                <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800" role="note">
                  Funds move from Pending Balance to Available Balance after guest check-in/settlement.
                </p>
              )}

              <div>
                <label htmlFor="withdrawalAmount" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Withdrawal Amount (₦)
                </label>
                <div className="flex">
                  <input
                    id="withdrawalAmount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={withdrawalAmount}
                    onChange={(event) => {
                      setWithdrawalAmount(event.target.value)
                      setFormError(null)
                    }}
                    placeholder="0.00"
                    disabled={data.availableBalance <= 0}
                    className="min-w-0 flex-1 rounded-l-xl border border-line px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 disabled:bg-slate-100"
                    data-testid="withdrawal-amount"
                  />
                  <button
                    type="button"
                    onClick={() => setWithdrawalAmount(String(data.availableBalance))}
                    disabled={data.availableBalance <= 0}
                    className="rounded-r-xl border border-l-0 border-brand-600 bg-brand-50 px-4 text-sm font-bold text-brand-700 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                    data-testid="max-withdrawal"
                  >
                    Max
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="bankName" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Bank Name
                </label>
                <select
                  id="bankName"
                  value={bankName}
                  onChange={(event) => {
                    setBankName(event.target.value)
                    setFormError(null)
                  }}
                  className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
                  data-testid="bank-name"
                >
                  <option value="">Select a Nigerian bank</option>
                  {BANK_OPTIONS.map((bank) => (
                    <option key={bank} value={bank}>{bank}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="accountNumber" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Account Number
                </label>
                <input
                  id="accountNumber"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={accountNumber}
                  onChange={(event) => {
                    setAccountNumber(event.target.value.replace(/\D/g, '').slice(0, 10))
                    setFormError(null)
                  }}
                  placeholder="10-digit account number"
                  className="w-full rounded-xl border border-line px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
                  data-testid="account-number"
                />
              </div>

              <div>
                <label htmlFor="accountName" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Account Name
                </label>
                <input
                  id="accountName"
                  type="text"
                  value={accountName}
                  onChange={(event) => {
                    setAccountName(event.target.value)
                    setFormError(null)
                  }}
                  placeholder="Account holder name"
                  className="w-full rounded-xl border border-line px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
                  data-testid="account-name"
                />
              </div>

              {formError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">
                  {formError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeWithdrawalModal}
                  className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isWithdrawalSubmitDisabled}
                  className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  data-testid="submit-withdrawal"
                >
                  Submit Withdrawal Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
