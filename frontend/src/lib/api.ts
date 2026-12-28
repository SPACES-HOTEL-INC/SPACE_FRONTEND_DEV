const ACCESS_TOKEN_KEY = 'hm_access_token'
const REFRESH_TOKEN_KEY = 'hm_refresh_token'
export const SESSION_EXPIRED_EVENT = 'hm:session-expired'

let refreshInFlight: Promise<string> | null = null
let sessionExpiryHandled = false

function getAuthStorages(): Storage[] {
  if (typeof window === 'undefined') return []
  return [window.localStorage, window.sessionStorage]
}

export function getStoredAuthToken(): string {
  if (typeof window === 'undefined') return ''

  return (
    localStorage.getItem(ACCESS_TOKEN_KEY) ||
    sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
    localStorage.getItem('token') ||
    localStorage.getItem('access_token') ||
    sessionStorage.getItem('access_token') ||
    sessionStorage.getItem('token') ||
    ''
  )
}

function getStoredRefreshToken(): string {
  if (typeof window === 'undefined') return ''
  return localStorage.getItem(REFRESH_TOKEN_KEY) || sessionStorage.getItem(REFRESH_TOKEN_KEY) || ''
}

export function storeAuthTokens(
  accessToken: string,
  refreshToken?: string,
  remember = true,
): void {
  const [localStorage, sessionStorage] = getAuthStorages()
  if (!localStorage || !sessionStorage) return

  const targetStorage = remember ? localStorage : sessionStorage
  const otherStorage = remember ? sessionStorage : localStorage

  otherStorage.removeItem(ACCESS_TOKEN_KEY)
  otherStorage.removeItem(REFRESH_TOKEN_KEY)
  otherStorage.removeItem('access_token')
  otherStorage.removeItem('token')

  targetStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  targetStorage.setItem('access_token', accessToken)
  if (refreshToken) {
    targetStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  } else {
    targetStorage.removeItem(REFRESH_TOKEN_KEY)
  }
  targetStorage.removeItem('token')
  sessionExpiryHandled = false
}

export function clearAuthTokens(): void {
  for (const storage of getAuthStorages()) {
    storage.removeItem(ACCESS_TOKEN_KEY)
    storage.removeItem(REFRESH_TOKEN_KEY)
    storage.removeItem('token')
    storage.removeItem('access_token')
  }
}

const DEFAULT_API_URL = 'https://backend.spaceaeon.online'
const configuredApiUrl = import.meta.env.VITE_API_URL

export const API_BASE_URL = (configuredApiUrl || DEFAULT_API_URL).replace(/\/+$/, '')
const API_ASSET_BASE_URL = API_BASE_URL

export function normalizeImageUrls(...sources: unknown[]): string[] {
  const imageUrls = new Set<string>()
  const urlKeys = [
    'url',
    'image_url',
    'imageUrl',
    'cover_image',
    'coverImage',
    'thumbnail',
    'image',
    'src',
    'path',
    'file_url',
    'fileUrl',
  ]
  const collectionKeys = ['images', 'photos', 'media', 'files', 'data']

  const addImage = (value: unknown, depth = 0): void => {
    if (depth > 4 || value == null) return

    if (typeof value === 'string') {
      const path = value.trim()
      if (!path) return

      try {
        imageUrls.add(new URL(path, `${API_ASSET_BASE_URL}/`).toString())
      } catch {
        return
      }
      return
    }

    if (Array.isArray(value)) {
      value.forEach((item) => addImage(item, depth + 1))
      return
    }

    if (typeof value !== 'object') return

    const record = value as Record<string, unknown>
    urlKeys.forEach((key) => addImage(record[key], depth + 1))
    collectionKeys.forEach((key) => addImage(record[key], depth + 1))
  }

  sources.forEach((source) => addImage(source))
  return [...imageUrls]
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

function resolveRequestUrl(input: RequestInfo | URL): RequestInfo | URL {
  if (typeof input === 'string' && input.startsWith('/')) return `${API_BASE_URL}${input}`
  return input
}

function isAuthEndpoint(input: RequestInfo | URL): boolean {
  const requestUrl = input instanceof Request ? input.url : input.toString()
  const pathname = new URL(requestUrl, window.location.origin).pathname
  return /\/api\/v1\/auth\/(?:login|refresh)\/?$/.test(pathname)
}

function notifySessionExpired(showNotice: boolean): void {
  if (sessionExpiryHandled || typeof window === 'undefined') return

  sessionExpiryHandled = true
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, {
    detail: showNotice ? { message: 'Your session has expired. Please sign in again.' } : {},
  }))
}

async function refreshAccessToken(refreshToken: string): Promise<string> {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    const url = `${API_BASE_URL}/api/v1/auth/refresh?refresh_token=${encodeURIComponent(refreshToken)}`
    const response = await fetch(url, { method: 'POST' })

    if (response.status === 401 || response.status === 403) {
      clearAuthTokens()
      notifySessionExpired(true)
      throw new ApiError('Your session has expired. Please sign in again.', response.status)
    }

    if (!response.ok) {
      throw new ApiError('Could not renew your session. Please try signing in again.', response.status)
    }

    let data: unknown
    try {
      data = await response.json()
    } catch {
      throw new ApiError('Token refresh returned an invalid response.', response.status)
    }

    if (
      !data ||
      typeof data !== 'object' ||
      typeof (data as Record<string, unknown>).access_token !== 'string' ||
      typeof (data as Record<string, unknown>).refresh_token !== 'string'
    ) {
      throw new ApiError('Token refresh returned an invalid response.', response.status)
    }

    const tokens = data as { access_token: string; refresh_token: string }
    if (!tokens.access_token || !tokens.refresh_token) {
      throw new ApiError('Token refresh returned an invalid response.', response.status)
    }

    const remember =
      localStorage.getItem(REFRESH_TOKEN_KEY) !== null ||
      (sessionStorage.getItem(REFRESH_TOKEN_KEY) === null &&
        localStorage.getItem(ACCESS_TOKEN_KEY) !== null)
    storeAuthTokens(tokens.access_token, tokens.refresh_token, remember)
    return tokens.access_token
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}

async function parseApiResponse(response: Response) {
  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json') || contentType.includes('+json')

  if (!response.ok) {
    const responseText = await response.text()
    if (isHtmlResponse(contentType, responseText)) {
      throw new ApiError(
        'The API returned an HTML page instead of JSON. Check that VITE_API_URL points to the backend.',
        response.status,
      )
    }
    let body: any = {}
    if (isJson && responseText) {
      try {
        body = JSON.parse(responseText)
      } catch {
        throw new ApiError('The API returned invalid JSON.', response.status)
      }
    }

    if (response.status === 401) {
      throw new ApiError(body.detail || 'Unauthorized. Please sign in again.', response.status)
    }
    if (response.status === 403) {
      throw new ApiError(body.detail || 'Forbidden. Host access required.', response.status)
    }
    if (response.status === 422) {
      const detail = body.detail
      if (Array.isArray(detail)) {
        const msgs = detail.map((d: any) => {
          if (typeof d === 'string') return d
          return `${d.loc?.slice(-1)[0] || 'field'}: ${d.msg || JSON.stringify(d)}`
        })
        throw new ApiError(msgs.join(', '), response.status)
      }
      throw new ApiError(detail || body.message || 'Validation failed.', response.status)
    }

    const message = body.detail || body.message || (
      response.status >= 500
        ? 'The server could not complete your request. Please try again.'
        : response.status === 404
          ? 'The requested item could not be found.'
          : 'The request could not be completed. Please try again.'
    )
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return ''

  const responseText = await response.text()
  if (isJson) {
    try {
      return JSON.parse(responseText)
    } catch {
      throw new ApiError('The API returned invalid JSON.', response.status)
    }
  }

  if (isHtmlResponse(contentType, responseText)) {
    throw new ApiError(
      'The API returned an HTML page instead of JSON. Check that VITE_API_URL points to the backend.',
      response.status,
    )
  }

  return responseText
}

function isHtmlResponse(contentType: string, responseText: string): boolean {
  return contentType.includes('text/html') || /^\s*<!doctype\s+html|^\s*<html[\s>]/i.test(responseText)
}

export async function fetchWithAuth(input: RequestInfo | URL, init?: RequestInit) {
  const url = resolveRequestUrl(input)
  const authEndpoint = isAuthEndpoint(url)
  const requestToken = authEndpoint ? '' : getStoredAuthToken()
  const makeRequest = (token: string) => {
    const headers = new Headers(url instanceof Request ? url.headers : undefined)
    new Headers(init?.headers as HeadersInit || {}).forEach((value, key) => headers.set(key, value))
    if (authEndpoint) headers.delete('Authorization')
    else if (token) headers.set('Authorization', `Bearer ${token}`)
    return fetch(url instanceof Request ? url.clone() : url, { ...(init || {}), headers })
  }

  const response = await makeRequest(requestToken)

  if (response.status === 401 && !authEndpoint) {
    const latestAccessToken = getStoredAuthToken()
    if (latestAccessToken && latestAccessToken !== requestToken) {
      return parseApiResponse(await makeRequest(latestAccessToken))
    }

    const refreshToken = getStoredRefreshToken()
    if (!refreshToken) {
      clearAuthTokens()
      notifySessionExpired(false)
      throw new ApiError('Unauthorized. Please sign in again.', response.status)
    }

    const newAccessToken = await refreshAccessToken(refreshToken)
    return parseApiResponse(await makeRequest(newAccessToken))
  }

  return parseApiResponse(response)
}

export async function getRoomsByProperty(propertyId: string): Promise<unknown> {
  return fetchWithAuth(
    `/api/v1/rooms/?property_id=${encodeURIComponent(propertyId)}`,
  )
}

export interface RoomUnavailability {
  id: string
  room_id: string
  created_by: string
  check_in_date: string
  check_out_date: string
  quantity: number
  status: string
  created_at: string
}

export interface CreateRoomUnavailabilityPayload {
  check_in_date: string
  check_out_date: string
  quantity: number
}

export async function fetchRoomUnavailability(roomId: string): Promise<RoomUnavailability[]> {
  const data: unknown = await fetchWithAuth(
    `/api/v1/rooms/${encodeURIComponent(roomId)}/unavailability`,
  )
  if (Array.isArray(data)) return data as RoomUnavailability[]
  throw new Error('The server returned an unexpected room block list.')
}

export async function createRoomUnavailability(
  roomId: string,
  payload: CreateRoomUnavailabilityPayload,
): Promise<RoomUnavailability> {
  return fetchWithAuth(`/api/v1/rooms/${encodeURIComponent(roomId)}/unavailability`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function deleteRoomUnavailability(roomId: string, blockId: string): Promise<void> {
  await fetchWithAuth(
    `/api/v1/rooms/${encodeURIComponent(roomId)}/unavailability/${encodeURIComponent(blockId)}`,
    { method: 'DELETE' },
  )
}

export async function createProperty(formData: FormData): Promise<unknown> {
  return fetchWithAuth('/api/v1/properties/', {
    method: 'POST',
    body: formData,
  })
}

export async function createRoom(formData: FormData): Promise<unknown> {
  return fetchWithAuth('/api/v1/rooms/upload', {
    method: 'POST',
    body: formData,
  })
}

export interface CreateReceptionistPayload {
  email: string
  role: 'receptionist'
  password: string
  full_name: string
  phone_number: string
}

export interface ReceptionistAccount {
  id: string
  email: string
  hotel_id: string
  role: string
  is_active: boolean
  full_name: string
  phone_number: string
  is_verified: boolean
  roles: string[]
  created_at?: string
}

function normalizeReceptionistList(data: unknown): ReceptionistAccount[] {
  if (Array.isArray(data)) return data as ReceptionistAccount[]
  if (!data || typeof data !== 'object') {
    throw new Error('Unexpected response while loading receptionist accounts.')
  }

  const response = data as Record<string, unknown>
  for (const key of ['receptionists', 'users', 'results', 'items', 'data']) {
    const value = response[key]
    if (Array.isArray(value)) return value as ReceptionistAccount[]
    if (key === 'data' && value && typeof value === 'object') {
      return normalizeReceptionistList(value)
    }
  }

  throw new Error('Unexpected response while loading receptionist accounts.')
}

export async function fetchReceptionists(): Promise<ReceptionistAccount[]> {
  try {
    const data: unknown = await fetchWithAuth('/api/v1/users/receptionists')
    if (data === '' || data == null) return []
    return normalizeReceptionistList(data)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return []
    throw error
  }
}

export async function createReceptionist(
  payload: CreateReceptionistPayload,
): Promise<ReceptionistAccount> {
  return fetchWithAuth('/api/v1/users/receptionists', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
}

// Define support types matching API Swagger spec
export interface SupportTicket {
  id: string
  subject: string
  date: string
  status: 'Open' | 'In Progress' | 'Resolved' | string
  message?: string
}

export interface CreateTicketPayload {
  subject: string
  message: string
}

// GET: Fetch user support tickets
export async function fetchSupportTickets(): Promise<SupportTicket[]> {
  // fetchWithAuth automatically prepends API_BASE_URL and parses JSON
  const data = await fetchWithAuth('/api/v1/support/tickets')
  return data
}

// POST: Create a new support ticket
export async function createSupportTicket(payload: CreateTicketPayload): Promise<SupportTicket> {
  const data = await fetchWithAuth('/api/v1/support/tickets', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  return data
}

// Booking types for host bookings
export interface HostBooking {
  id: string;
  guest_id: string;
  guest_name?: string;
  guest_email?: string;
  room_id: string;
  room_title?: string;
  property_id?: string;
  property_name?: string;
  check_in_date: string;
  check_out_date: string;
  num_nights: number;
  num_guests?: number;
  total_price: number;
  status: string;
  spc_code?: string;
  checked_in_at?: string | null;
  payment_status?: string;
  special_requests?: string;
  created_at: string;
  updated_at?: string;
}

export interface HostProperty {
  id: string;
  hotel_name: string;
  property_type?: string;
  address?: string;
  city?: string;
  balance?: number | string | null;
  pending_balance?: number | string | null;
}

// GET: Fetch bookings for host properties
export async function fetchHostBookings(): Promise<HostBooking[]> {
  const data: any = await fetchWithAuth('/api/v1/bookings/host-bookings');

  // Normalise common API shapes -> always return an array of HostBooking
  if (!data) return []
  if (Array.isArray(data)) return data
  if (Array.isArray(data.results)) return data.results
  if (Array.isArray(data.data)) return data.data
  if (Array.isArray(data.bookings)) return data.bookings

  // If the server returned a single object for some reason, wrap it
  if (typeof data === 'object') return [data]

  return []
}

// GET: Fetch properties owned by the authenticated host.
function normalizeHostProperties(data: unknown): HostProperty[] {
  if (Array.isArray(data)) return data as HostProperty[]
  if (!data || typeof data !== 'object') {
    throw new Error('Unexpected response while loading host properties.')
  }

  const response = data as Record<string, unknown>
  for (const key of ['properties', 'results', 'items', 'data']) {
    const value = response[key]
    if (Array.isArray(value)) return value as HostProperty[]
    if (key === 'data' && value && typeof value === 'object') {
      return normalizeHostProperties(value)
    }
  }

  throw new Error('Unexpected response while loading host properties.')
}

export async function fetchHostProperties(): Promise<HostProperty[]> {
  const data: unknown = await fetchWithAuth('/api/v1/properties/mine')
  return normalizeHostProperties(data)
}

export interface CheckInBookingResponse {
  id: string
  room_id: string
  property_id: string
  guest_id: string
  guest_name: string
  guest_email: string
  property_name: string
  room_title: string
  check_in_date: string
  check_out_date: string
  num_guests: number
  num_nights: number
  total_price: number
  special_requests: string
  status: string
  payment_status: string
  checked_in_at: string | null
  created_at: string
  updated_at: string
}

export async function checkInBooking(
  bookingId: string,
  spcCode: string,
): Promise<CheckInBookingResponse> {
  return fetchWithAuth(`/api/v1/bookings/${encodeURIComponent(bookingId)}/check-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ spc_code: spcCode }),
  })
}

export async function checkOutBooking(bookingId: string): Promise<void> {
  const endpoint = `/api/v1/bookings/${encodeURIComponent(bookingId)}`
  try {
    await fetchWithAuth(`${endpoint}/check-out`, { method: 'POST' })
    return
  } catch (error) {
    if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 405)) {
      throw error
    }
  }

  try {
    await fetchWithAuth(endpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    })
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 405)) {
      throw new ApiError(
        'Guest check-out is not available yet because the backend check-out endpoint is pending.',
        error.status,
      )
    }
    throw error
  }
}

// Try to fetch weekly availability rows derived from host bookings.
// If the backend exposes a dedicated endpoint in future we can switch to it.
export async function fetchWeeklyAvailability(): Promise<any[]> {
  try {
    // Attempt a dedicated availability endpoint first (non-fatal if 404)
    const resp: any = await fetchWithAuth('/api/v1/availability/weekly')
    if (Array.isArray(resp)) return resp
    if (Array.isArray(resp.data)) return resp.data
  } catch (_e) {
    // ignore and fallback to deriving from bookings
  }

  // Fallback: derive availability from host bookings
  try {
    const bookings = await fetchHostBookings()
    return bookings
  } catch (_e) {
    return []
  }
}