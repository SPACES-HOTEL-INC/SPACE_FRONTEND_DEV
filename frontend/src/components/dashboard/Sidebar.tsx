import { X, LogOut, Settings, LifeBuoy, Users } from 'lucide-react'
import Brand from '../ui/Brand'
import { cn } from '../../lib/ui'
import { NAV_ITEMS } from '../../data/mockData'
import type { Session, Branch } from '../../types'

interface SidebarProps {
  active: string
  onSelect: (id: string) => void
  mobileOpen: boolean
  onClose: () => void
  onSignOut: () => void
  session?: Session
  branches?: Branch[]
  onOpenStaffModal?: () => void
}

function SidebarContent({
  active,
  onSelect,
  onSignOut,
  session,
  onOpenStaffModal,
  isMobileDrawer = false,
}: Pick<SidebarProps, 'active' | 'onSelect' | 'onSignOut' | 'session' | 'branches' | 'onOpenStaffModal'> & {
  isMobileDrawer?: boolean
}) {
  const isCEO = session?.role !== 'RECEPTIONIST'
  const isReceptionist = !isCEO

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'flex h-16 items-center px-6',
          isMobileDrawer && 'h-auto min-h-16 pt-[env(safe-area-inset-top)]',
        )}
      >
        <Brand />
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" data-testid="sidebar-nav">
        <div className="flex items-center justify-between px-3 pb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Console
          </span>
        </div>

        {NAV_ITEMS.filter((item) =>
          isReceptionist ? item.id === 'rooms' || item.id === 'bookings' : true,
        ).map(({ id, label, icon: Icon }) => {
          const isActive = id === active
          const displayLabel = id === 'rooms' || id === 'manage-rooms' ? 'Property Type' : label

          return (
            <button
              key={id}
              onClick={() => onSelect(id)}
              className={cn(
                'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200',
                isActive
                  ? 'bg-brand-600 text-white shadow-[0_10px_20px_-10px_rgba(15,118,110,0.8)]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-ink',
              )}
              data-testid={`nav-item-${id}`}
            >
              <Icon
                className={cn(
                  'h-5 w-5 transition-colors',
                  isActive ? 'text-white' : 'text-slate-400 group-hover:text-brand-600',
                )}
              />
              {displayLabel}
            </button>
          )
        })}

      </nav>

      <div className="space-y-1 border-t border-line px-3 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {isCEO && (
          <button
            onClick={() => onSelect('settings')}
            className={cn(
              'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200',
              active === 'settings'
                ? 'bg-brand-600 text-white shadow-[0_10px_20px_-10px_rgba(15,118,110,0.8)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-ink',
            )}
            data-testid="nav-item-settings"
          >
            <Settings
              className={cn(
                'h-5 w-5 transition-colors',
                active === 'settings' ? 'text-white' : 'text-slate-400 group-hover:text-brand-600',
              )}
            />
            Settings
          </button>
        )}
        {isCEO && (
          <button
            onClick={() => onSelect('support')}
            className={cn(
              'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200',
              active === 'support'
                ? 'bg-brand-600 text-white shadow-[0_10px_20px_-10px_rgba(15,118,110,0.8)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-ink',
            )}
            data-testid="nav-item-support"
          >
            <LifeBuoy
              className={cn(
                'h-5 w-5 transition-colors',
                active === 'support' ? 'text-white' : 'text-slate-400 group-hover:text-brand-600',
              )}
            />
            Support
          </button>
        )}
        <button
          onClick={onSignOut}
          className={cn(
            'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200',
            active === 'sign-out'
              ? 'bg-brand-600 text-white shadow-[0_10px_20px_-10px_rgba(15,118,110,0.8)]'
              : 'text-slate-600 hover:bg-slate-100 hover:text-ink',
          )}
          data-testid="sign-out-button"
        >
          <LogOut className="h-5 w-5 text-slate-400" /> Sign out
        </button>
      </div>
    </div>
  )
}

export default function Sidebar({
  active,
  onSelect,
  mobileOpen,
  onClose,
  onSignOut,
  session,
  branches,
  onOpenStaffModal,
}: SidebarProps) {
  const handleSelect = (id: string) => {
    onSelect(id)
    onClose()
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-line bg-white lg:block">
        <SidebarContent
          active={active}
          onSelect={onSelect}
          onSignOut={onSignOut}
          session={session}
          branches={branches}
          onOpenStaffModal={onOpenStaffModal}
        />
      </aside>

      <div
        className={cn(
          'fixed inset-0 z-50 lg:hidden',
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none',
        )}
        aria-hidden={!mobileOpen}
      >
        <div
          className={cn(
            'absolute inset-0 bg-ink/40 backdrop-blur-sm transition-opacity duration-300',
            mobileOpen ? 'opacity-100' : 'opacity-0',
          )}
          onClick={onClose}
        />
        <div
          className={cn(
            'absolute inset-y-0 left-0 w-[280px] max-w-[82%] overflow-y-auto bg-white shadow-card-lg transition-transform duration-300',
            mobileOpen ? 'translate-x-0' : '-translate-x-full',
          )}
          data-testid="mobile-sidebar"
        >
          <button
            onClick={onClose}
            className="absolute right-3 top-[calc(env(safe-area-inset-top)+1rem)] rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-ink"
            aria-label="Close menu"
            data-testid="close-sidebar-button"
          >
            <X className="h-5 w-5" />
          </button>
          <SidebarContent
            active={active}
            onSelect={handleSelect}
            onSignOut={onSignOut}
            session={session}
            branches={branches}
            onOpenStaffModal={onOpenStaffModal}
            isMobileDrawer
          />
        </div>
      </div>
    </>
  )
}