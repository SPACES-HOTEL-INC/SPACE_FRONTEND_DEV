import { Menu, Bell, Search } from 'lucide-react'
import type { Session, Branch } from '../../types'

interface MiniHeaderProps {
  session?: Session
  branches?: Branch[]
  onOpenMenu: () => void
}

export default function MiniHeader({ session, branches, onOpenMenu }: MiniHeaderProps) {
  // Prefer the signed-in manager's name over the property name.
  const activeHotelName =
    session?.user?.full_name ||
    session?.hotelName ||
    branches?.[0]?.name ||
    'My Property'

  // Dynamic Merchant ID derived from session or user ID
  const merchantId =
    session?.merchantId ||
    (session?.user?.id
      ? `MER-${session.user.id.slice(0, 4).toUpperCase()}`
      : 'MER-HOST')

  // Generate dynamic initials for the avatar box
  const avatarInitials =
    activeHotelName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase() || 'MP'

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/80 pt-[env(safe-area-inset-top)] backdrop-blur-lg">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          onClick={onOpenMenu}
          className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink lg:hidden"
          aria-label="Open menu"
          data-testid="open-menu-button"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Dynamic Identity */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <h1
              className="min-w-0 truncate text-base font-extrabold tracking-tight text-ink sm:text-lg"
              data-testid="header-hotel-name"
            >
              {activeHotelName}
            </h1>
            <span
              className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 sm:inline-flex"
              data-testid="online-status-indicator"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Online
            </span>
          </div>
          <p className="truncate text-xs text-slate-500" data-testid="header-merchant-id">
            Merchant ID · {merchantId}
          </p>
        </div>

        {/* Search (desktop) */}
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
          <input
            placeholder="Search bookings, rooms, guests…"
            className="w-64 rounded-xl border border-line bg-canvas py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-slate-400 focus-ring"
            data-testid="header-search-input"
          />
        </div>

        <button
          className="relative rounded-xl border border-line bg-white p-2.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-ink"
          aria-label="Notifications"
          data-testid="notifications-button"
        >
          <Bell className="h-5 w-5" />
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand-500 ring-2 ring-white" />
        </button>

        <div className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-sm font-bold text-white">
          {avatarInitials}
        </div>
      </div>
    </header>
  )
}