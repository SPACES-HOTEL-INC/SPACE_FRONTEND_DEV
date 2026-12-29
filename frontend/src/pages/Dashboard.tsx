import { useState, useEffect, useCallback, useRef } from 'react'
import { CheckCircle2, Loader2 } from 'lucide-react'
import Sidebar from '../components/dashboard/Sidebar'
import MiniHeader from '../components/dashboard/MiniHeader'
import OverviewView, { type OverviewShortcut } from '../components/dashboard/OverviewView'
import ManageRooms from '../components/dashboard/ManageRooms'
import Bookings from '../components/dashboard/Bookings'
import Payouts from '../components/dashboard/Payouts'
import Receptionists from '../components/dashboard/Receptionists'
import SettingsView from '../components/dashboard/SettingsView'
import SupportView from '../components/dashboard/SupportView'
import StaffModal from '../components/dashboard/StaffModal'
import type { Session, Branch, StaffAccount } from '../types'
import { createReceptionist, fetchReceptionists, fetchWithAuth } from '../lib/api'
import type { ReceptionistAccount } from '../lib/api'
import { getOverviewCacheKey, getProfileCacheKey } from '../lib/dashboardCache'

interface DashboardProps {
  session: Session
  onSignOut: () => void
}

interface Toast {
  title: string
  message: string
}

interface ApiProperty {
  id: string
  hotel_name: string
  property_type: string
  address: string
  city?: string
}

interface UserProfile {
  id?: string
  full_name?: string
  email?: string
  role?: string
  roles?: string[]
}

function readCachedUserProfile(session: Session): UserProfile | null {
  const cacheKey = getProfileCacheKey(session)
  if (!cacheKey) return null

  try {
    const cached: unknown = JSON.parse(window.localStorage.getItem(cacheKey) || 'null')
    if (!cached || typeof cached !== 'object' || Array.isArray(cached)) return null

    const profile = (cached as { version?: unknown; profile?: unknown }).profile
    if ((cached as { version?: unknown }).version !== 1 || !profile || typeof profile !== 'object' || Array.isArray(profile)) {
      return null
    }

    const value = profile as Record<string, unknown>
    const roles = Array.isArray(value.roles) && value.roles.every((role) => typeof role === 'string')
      ? value.roles as string[]
      : undefined
    const role = typeof value.role === 'string' ? value.role : undefined
    if (!role && !roles?.length) return null

    return {
      id: typeof value.id === 'string' ? value.id : undefined,
      full_name: typeof value.full_name === 'string' ? value.full_name : undefined,
      email: typeof value.email === 'string' ? value.email : undefined,
      role,
      roles,
    }
  } catch (error) {
    console.error('Unable to read cached user profile:', error)
    return null
  }
}

function cacheUserProfile(session: Session, profile: UserProfile) {
  const cacheKey = getProfileCacheKey(session)
  if (!cacheKey || (!profile.role && !profile.roles?.length)) return

  try {
    window.localStorage.setItem(cacheKey, JSON.stringify({ version: 1, profile }))
  } catch (error) {
    console.error('Unable to cache user profile:', error)
  }
}

function isReceptionistRole(role?: string) {
  return role?.toLowerCase() === 'receptionist'
}

function isReceptionistProfile(user?: { role?: string; roles?: string[] } | null) {
  return isReceptionistRole(user?.role) || Boolean(user?.roles?.some(isReceptionistRole))
}

function mapReceptionistToStaff(account: ReceptionistAccount): StaffAccount {
  return {
    id: account.id,
    name: account.full_name || 'Receptionist',
    email: account.email || '',
    role: 'RECEPTIONIST',
    hotelId: account.hotel_id || '',
    phoneNumber: account.phone_number || '',
    createdAt: account.created_at || '',
    isActive: account.is_active,
  }
}

const getTabFromUrl = (): string => {
  const params = new URLSearchParams(window.location.search)
  const queryTab = params.get('tab')
  if (queryTab) return queryTab

  const path = window.location.pathname.split('/').filter(Boolean)
  const route = path[0]?.toLowerCase()
  if (route === 'settings') return 'settings'
  if (route === 'property-type') return 'rooms'
  if (route && ['overview', 'rooms', 'bookings', 'payouts', 'receptionists', 'support'].includes(route)) {
    return route
  }
  return 'overview'
}

export default function Dashboard({ session, onSignOut }: DashboardProps) {
  const [activeNav, setActiveNav] = useState<string>(getTabFromUrl)
  const [payoutFocus, setPayoutFocus] = useState<'available' | 'pending' | 'revenue' | null>(null)
  const [activeBookingsOnly, setActiveBookingsOnly] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false)
  const [branches, setBranches] = useState<Branch[]>([])
  const [cachedUserProfile] = useState(() => readCachedUserProfile(session))
  const [userProfile, setUserProfile] = useState<UserProfile | null>(cachedUserProfile)
  const [userProfileLoaded, setUserProfileLoaded] = useState(Boolean(cachedUserProfile))
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([])
  const [isLoadingStaff, setIsLoadingStaff] = useState(true)
  const [staffLoadError, setStaffLoadError] = useState<string | null>(null)
  const staffRequestVersion = useRef(0)
  const hasLoadedStaffAccounts = useRef(false)
  const overviewCacheKey = getOverviewCacheKey(session)

  const hasProfileRole = Boolean(userProfile?.role || userProfile?.roles?.length)
  const isReceptionist = hasProfileRole
    ? isReceptionistProfile(userProfile)
    : isReceptionistProfile(session.user) || isReceptionistRole(session.role)
  const displayedNav =
    isReceptionist && activeNav !== 'bookings' && activeNav !== 'rooms'
      ? 'bookings'
      : activeNav

  useEffect(() => {
    const handlePopState = () => {
      const requestedTab = getTabFromUrl()
      if (isReceptionist && requestedTab !== 'bookings' && requestedTab !== 'rooms') {
        window.history.replaceState({ tab: 'bookings' }, '', '/?tab=bookings')
        setActiveNav('bookings')
        return
      }
      setActiveNav(requestedTab)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [isReceptionist])

  useEffect(() => {
    if (!userProfileLoaded || !isReceptionist) return
    if (activeNav === 'bookings' || activeNav === 'rooms') return

    setActiveNav('bookings')
    window.history.replaceState({ tab: 'bookings' }, '', '/?tab=bookings')
  }, [activeNav, isReceptionist, userProfileLoaded])

  const handleNavSelect = (navId: string) => {
    const nextNav = isReceptionist && navId !== 'bookings' && navId !== 'rooms' ? 'bookings' : navId
    setActiveNav(nextNav)
    const newUrl = nextNav === 'overview' ? '/' : `/?tab=${nextNav}`
    if (window.location.pathname + window.location.search !== newUrl) {
      window.history.pushState({ tab: nextNav }, '', newUrl)
    }
  }

  const handleOverviewShortcut = (shortcut: OverviewShortcut) => {
    if (shortcut === 'available-balance' || shortcut === 'pending-balance' || shortcut === 'paid-revenue') {
      setPayoutFocus(
        shortcut === 'available-balance' ? 'available' : shortcut === 'pending-balance' ? 'pending' : 'revenue',
      )
      handleNavSelect('payouts')
      return
    }

    if (shortcut === 'active-bookings') {
      setActiveBookingsOnly(true)
      handleNavSelect('bookings')
      return
    }

    handleNavSelect('rooms')
  }

  const clearPayoutFocus = useCallback(() => setPayoutFocus(null), [])

  const loadStaffAccounts = useCallback(async () => {
    const requestVersion = ++staffRequestVersion.current
    setIsLoadingStaff(true)
    setStaffLoadError(null)

    try {
      const accounts = await fetchReceptionists()
      if (requestVersion !== staffRequestVersion.current) return
      setStaffAccounts(accounts.map(mapReceptionistToStaff))
    } catch (error) {
      if (requestVersion !== staffRequestVersion.current) return
      setStaffLoadError(error instanceof Error ? error.message : 'Unable to load receptionist accounts.')
    } finally {
      if (requestVersion === staffRequestVersion.current) setIsLoadingStaff(false)
    }
  }, [])

  useEffect(() => {
    if (!userProfileLoaded || isReceptionist) return
    if (hasLoadedStaffAccounts.current && displayedNav !== 'receptionists') return

    hasLoadedStaffAccounts.current = true
    void loadStaffAccounts()
  }, [displayedNav, isReceptionist, loadStaffAccounts, userProfileLoaded])

  useEffect(() => {
    async function loadDashboardData() {
      try {
        const userData = await fetchWithAuth('/api/v1/users/me') as UserProfile
        setUserProfile(userData)
        cacheUserProfile(session, userData)
      } catch (err) {
        console.error('❌ User profile request error:', err)
      } finally {
        setUserProfileLoaded(true)
      }

      // Fetch Host Properties
      try {
        const propData = await fetchWithAuth('/api/v1/properties/mine') as ApiProperty[]
        console.log('✅ Properties fetched:', propData)

        if (Array.isArray(propData) && propData.length > 0) {
          const mappedBranches: Branch[] = propData.map((prop) => ({
            id: prop.id,
            name: prop.hotel_name,
            propertyType: prop.property_type,
            address: prop.address,
            city: prop.city || '',
          }))
          setBranches(mappedBranches)
        }
      } catch (err) {
        console.error('❌ Properties request error:', err)
      }
    }

    loadDashboardData()
  }, [session])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2800)
    return () => clearTimeout(t)
  }, [toast])

  const notify = (title: string, message: string) => setToast({ title, message })

  const updatedSession: Session = {
    ...session,
    role: isReceptionist
      ? 'RECEPTIONIST'
      : userProfileLoaded
        ? userProfile?.role || 'HOTEL_OWNER'
        : session.role,
    hotelName: branches[0]?.name || userProfile?.full_name || session?.hotelName || 'My Account',
    merchantId: userProfile?.id
      ? `MER-${userProfile.id.slice(0, 4).toUpperCase()}`
      : session?.merchantId || 'MER-HOST',
    user: userProfile || session?.user,
  }

  if (!userProfileLoaded) {
    return (
      <div
        className="flex h-full w-full items-center justify-center bg-canvas"
        role="status"
        aria-label="Loading your account"
      >
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      </div>
    )
  }

  const handleCreateStaff = async (staffData: {
    name: string
    email: string
    pass: string
    phoneNumber: string
  }) => {
    const shouldRefreshAfterCreate = displayedNav === 'receptionists'
    const receptionist = await createReceptionist({
      email: staffData.email,
      role: 'receptionist',
      password: staffData.pass,
      full_name: staffData.name,
      phone_number: staffData.phoneNumber,
    })
    const newStaff = mapReceptionistToStaff(receptionist)
    setStaffAccounts((previous) => [
      ...previous.filter((staff) => staff.id !== newStaff.id),
      newStaff,
    ])
    setIsStaffModalOpen(false)
    handleNavSelect('receptionists')
    notify(
      'Account Created',
      `Receptionist account created for ${receptionist.full_name}.`,
    )
    if (shouldRefreshAfterCreate) void loadStaffAccounts()
  }

  return (
    <div className="flex h-full w-full max-w-full overflow-x-hidden overflow-y-hidden bg-canvas">
      <Sidebar
        active={displayedNav}
        onSelect={handleNavSelect}
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        onSignOut={onSignOut}
        session={updatedSession}
        branches={branches}
        onOpenStaffModal={() => setIsStaffModalOpen(true)}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:pl-[264px]">
        <MiniHeader
          session={updatedSession}
          branches={branches}
          onOpenMenu={() => setMenuOpen(true)}
        />

        <main className="mx-auto min-h-0 w-full min-w-0 max-w-full flex-1 overflow-y-auto overscroll-contain px-4 py-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8 lg:pb-[calc(4rem+env(safe-area-inset-bottom))]">
          {displayedNav === 'overview' && (
            <OverviewView
              key={overviewCacheKey || 'overview'}
              cacheKey={overviewCacheKey}
              onSessionInvalid={onSignOut}
              onShortcut={handleOverviewShortcut}
            />
          )}
          {(displayedNav === 'rooms' || displayedNav === 'property-type' || displayedNav === 'manage-rooms') && (
            <ManageRooms onNotify={notify} readOnly={isReceptionist} />
          )}
          {displayedNav === 'bookings' && (
            <Bookings
              onNotify={notify}
              activeOnly={activeBookingsOnly}
              onClearActiveFilter={() => setActiveBookingsOnly(false)}
            />
          )}
          {displayedNav === 'payouts' && (
            <Payouts
              onSessionInvalid={onSignOut}
              onNotify={notify}
              focusTarget={payoutFocus}
              onFocusComplete={clearPayoutFocus}
            />
          )}
          {displayedNav === 'receptionists' && (
            <Receptionists
              staffAccounts={staffAccounts}
              isLoading={isLoadingStaff}
              loadError={staffLoadError}
              onRetry={() => void loadStaffAccounts()}
              onOpenStaffModal={() => setIsStaffModalOpen(true)}
            />
          )}
          {displayedNav === 'settings' && (
            <SettingsView
              initialFullName={userProfile?.full_name || session.user?.full_name}
              onProfileNameSaved={(fullName) =>
                setUserProfile((profile) => ({ ...profile, full_name: fullName }))
              }
            />
          )}
          {displayedNav === 'support' && <SupportView />}
        </main>
      </div>

      <StaffModal
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        onCreateStaff={handleCreateStaff}
      />

      {toast && (
        <div
          className="fixed bottom-5 right-5 z-[60] flex animate-toast-in items-center gap-3 rounded-2xl border border-emerald-200 bg-white px-4 py-3.5 shadow-card-lg sm:bottom-6 sm:right-6"
          data-testid="app-toast"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink" data-testid="app-toast-title">
              {toast.title}
            </p>
            <p className="text-xs text-slate-500" data-testid="app-toast-message">
              {toast.message}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}