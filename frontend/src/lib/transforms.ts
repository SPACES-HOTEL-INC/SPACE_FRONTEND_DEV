import type { HostBooking } from './api'
import type { Booking, BookingStatus } from '../types'

const statusMap: Record<string, BookingStatus> = {
  pending: 'Pending',
  paid: 'Confirmed',
  confirmed: 'Confirmed',
  checked_in: 'Checked-In',
  checked_out: 'Completed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'Cancelled',
}

function toInitials(name?: string) {
  if (!name) return ''
  const parts = name.trim().split(/\s+/)
  const initials = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('')
  return initials
}

function formatDate(iso?: string) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
  } catch (_e) {
    return iso
  }
}

export function mapHostBookingToBooking(h: HostBooking): Booking {
  const statusKey = (h.status || '').toLowerCase().replace(/-/g, '_')
  const status: BookingStatus =
    statusKey === 'completed' || statusKey === 'checked_out' || statusKey === 'cancelled' || statusKey === 'no_show'
      ? statusMap[statusKey]
      : h.checked_in_at
        ? 'Checked-In'
        : statusMap[statusKey] || 'Pending'

  return {
    id: h.id,
    guestId: h.guest_id,
    roomId: h.room_id,
    propertyId: h.property_id,
    guest: h.guest_name || '',
    guestName: h.guest_name || '',
    guestEmail: h.guest_email || '',
    propertyName: h.property_name || '',
    spcCode: h.spc_code || '',
    checkedInAt: h.checked_in_at,
    paymentStatus: h.payment_status,
    initials: toInitials(h.guest_name),
    roomType: h.room_title || '',
    roomTypeName: h.room_title || '',
    checkIn: formatDate(h.check_in_date),
    checkOut: formatDate(h.check_out_date),
    checkInDate: h.check_in_date,
    checkOutDateRaw: h.check_out_date,
    checkOutDate: h.check_out_date,
    nights: h.num_nights || 0,
    guestCount: h.num_guests,
    partySize: h.num_guests,
    amount: h.total_price || 0,
    totalPrice: h.total_price,
    apiStatus: h.status,
    status,
    specialRequest: h.special_requests || '',
    createdAt: h.created_at,
    updatedAt: h.updated_at,
  }
}
