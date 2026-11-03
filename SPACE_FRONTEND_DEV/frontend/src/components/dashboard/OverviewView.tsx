import { useState, useEffect } from 'react'
import type { Branch } from '../../types'
import { Home, Calendar, DollarSign, Activity, Loader2, AlertCircle } from 'lucide-react'

// Adjust this to match your sign-in base URL
import { API_BASE_URL, getStoredAuthToken } from '../../lib/api'

// Types based on the OpenAPI schema
interface Property {
  id: string
  hotel_name: string
  property_type: string
  is_active: boolean
}

interface Booking {
  id: string
  total_price: number | null
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show'
  check_in_date: string
}

interface OverviewData {
  totalRevenue: number
  totalProperties: number
  activeBookings: number
  recentBookings: Booking[]
}

interface Props {
  branches?: Branch[]
  sessionToken?: string
  onSessionInvalid: () => void
}

export default function Overview({ branches, sessionToken, onSessionInvalid }: Props) {
  const [data, setData] = useState<OverviewData>({
    totalRevenue: 0,
    totalProperties: 0,
    activeBookings: 0,
    recentBookings: [],
  })
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const fetchOverviewData = async () => {
      setLoading(true)
      setErrorMessage(null)
      setData({
        totalRevenue: 0,
        totalProperties: branches?.length || 0,
        activeBookings: 0,
        recentBookings: [],
      })

      try {
        const token = (sessionToken || getStoredAuthToken()).replace(/^["']|["']$/g, '').trim()
        if (!token) {
          onSessionInvalid()
          return
        }

        const headers = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
        headers['Authorization'] = `Bearer ${token.replace(/^Bearer\s+/i, '')}`

        // Only fetch bookings here; properties are supplied via `branches` prop
        const bookingsRes = await fetch(`${API_BASE_URL}/api/v1/bookings/host-bookings`, { headers })

        if (bookingsRes.status === 401) {
          onSessionInvalid()
          return
        }

        if (bookingsRes.status === 403) {
          console.warn('Bookings request forbidden. Check the authenticated account role and permissions.')
          return
        }

        if (!bookingsRes.ok && bookingsRes.status !== 404) {
          if (bookingsRes.status >= 500) {
            throw new Error('Failed to fetch bookings for dashboard. Please check your connection.')
          }
          throw new Error(`Unable to load bookings (HTTP ${bookingsRes.status}).`)
        }

        let bookings: Booking[] = []
        if (bookingsRes.ok) {
          const responseText = await bookingsRes.text()
          const responseData: unknown = responseText.trim() ? JSON.parse(responseText) : null
          if (Array.isArray(responseData)) {
            bookings = responseData
          } else if (responseData && typeof responseData === 'object') {
            const payload = responseData as {
              results?: unknown
              data?: unknown
              bookings?: unknown
            }
            const records = [payload.results, payload.data, payload.bookings].find(Array.isArray)
            if (records) bookings = records
          }
        }

        // Calculate Overview Metrics
        const totalProperties = (branches && Array.isArray(branches)) ? branches.length : 0
        
        // Active bookings (pending or confirmed)
        const activeBookings = bookings.filter(b => 
          b.status === 'pending' || b.status === 'confirmed'
        ).length

        // Calculate Revenue (Example: sum of completed/confirmed bookings)
        const totalRevenue = bookings
          .filter(b => b.status === 'completed' || b.status === 'confirmed')
          .reduce((sum, booking) => sum + (booking.total_price || 0), 0)

        // Sort by newest check-in dates for recent activity
        const recentBookings = [...bookings]
          .sort((a, b) => new Date(b.check_in_date).getTime() - new Date(a.check_in_date).getTime())
          .slice(0, 5)

        if (isMounted) {
          setData({
            totalProperties,
            activeBookings,
            totalRevenue,
            recentBookings
          })
        }
      } catch (err: any) {
        console.error('Overview fetch error:', err)
        if (isMounted) {
          setErrorMessage(
            err instanceof TypeError
              ? 'Failed to fetch bookings for dashboard. Please check your connection.'
              : err.message || 'Unable to load overview data.',
          )
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    fetchOverviewData()

    return () => {
      isMounted = false
    }
  }, [branches, sessionToken, onSessionInvalid])

  return (
    <div className="space-y-6 animate-rise">
      <header>
        <h2 className="text-2xl font-bold tracking-tight text-ink">Dashboard Overview</h2>
        <p className="text-sm text-slate-500">Here is what is happening with your properties today.</p>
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

      {/* Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Revenue Card */}
        <div className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-500">Total Revenue</h3>
            <DollarSign className="h-5 w-5 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-ink">
            ₦{data?.totalRevenue.toLocaleString()}
          </p>
        </div>

        {/* Active Bookings Card */}
        <div className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-500">Active Bookings</h3>
            <Calendar className="h-5 w-5 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-ink">{data?.activeBookings}</p>
        </div>

        {/* Properties Card */}
        <div className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-500">Properties</h3>
            <Home className="h-5 w-5 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-ink">{data?.totalProperties}</p>
        </div>
        
        {/* Conversion/Activity Card */}
        <div className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-500">Status</h3>
            <Activity className="h-5 w-5 text-green-500" />
          </div>
          <p className="mt-2 text-xl font-bold text-green-600">Online & Active</p>
        </div>
      </div>
    </div>
  )
}