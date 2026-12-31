import { Users, Plus, Mail, ShieldCheck, Building2, Phone } from 'lucide-react'
import type { StaffAccount } from '../../types'

interface ReceptionistsProps {
  staffAccounts: StaffAccount[]
  isLoading: boolean
  loadError: string | null
  onRetry: () => void
  onOpenStaffModal: () => void
}

export default function Receptionists({
  staffAccounts,
  isLoading,
  loadError,
  onRetry,
  onOpenStaffModal,
}: ReceptionistsProps) {
  const staffList = staffAccounts

  return (
    <section className="space-y-6" data-testid="receptionists-panel">
      <div className="flex flex-col gap-4 rounded-3xl border border-line bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Team</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink">Receptionists</h2>
        </div>

        <button
          type="button"
          onClick={onOpenStaffModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          data-testid="create-receptionist-button"
        >
          <Plus className="h-4 w-4" />
          Create receptionist profile
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {isLoading && staffList.length === 0 ? (
          Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="animate-pulse rounded-3xl border border-line bg-white p-5 shadow-card"
              data-testid="receptionist-card-skeleton"
            >
              <div className="flex items-center justify-between">
                <div className="h-12 w-12 rounded-2xl bg-slate-100" />
                <div className="h-6 w-16 rounded-full bg-slate-100" />
              </div>
              <div className="mt-4 h-5 w-2/3 rounded bg-slate-100" />
              <div className="mt-2 h-4 w-4/5 rounded bg-slate-100" />
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="h-4 w-3/4 rounded bg-slate-100" />
                <div className="mt-3 h-4 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
          ))
        ) : loadError && staffList.length === 0 ? (
          <div className="col-span-full rounded-3xl border border-red-200 bg-red-50 p-8 text-center" role="alert">
            <h3 className="text-lg font-bold text-red-800">Could not load receptionists</h3>
            <p className="mt-2 text-sm text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Try again
            </button>
          </div>
        ) : staffList.length === 0 ? (
          <div className="col-span-full rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center shadow-card-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-600">
              <Users className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">No receptionists yet</h3>
            <p className="mt-2 text-sm text-slate-500">
              Invite your first front-desk staff member to manage arrivals, check-ins, and guest operations.
            </p>
            <button
              type="button"
              onClick={onOpenStaffModal}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Add receptionist
            </button>
          </div>
        ) : (
          <>
            {loadError && (
              <div className="col-span-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
                Could not refresh receptionist accounts: {loadError}
              </div>
            )}
            {isLoading && (
              <div className="animate-pulse rounded-3xl border border-line bg-white p-5 shadow-card" data-testid="receptionist-card-skeleton">
                <div className="h-12 w-12 rounded-2xl bg-slate-100" />
                <div className="mt-4 h-5 w-2/3 rounded bg-slate-100" />
                <div className="mt-2 h-4 w-4/5 rounded bg-slate-100" />
              </div>
            )}
            {staffList.map((staff) => (
              <article
                key={staff.id}
                className="rounded-3xl border border-line bg-white p-5 shadow-card"
                data-testid={`receptionist-card-${staff.id}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-base font-bold text-brand-700">
                    {staff.name
                      .split(' ')
                      .map((part) => part[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] ${staff.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {staff.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="mt-4">
                  <h3 className="text-lg font-bold text-ink">{staff.name}</h3>
                  <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                    <Mail className="h-4 w-4" />
                    {staff.email}
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                    <Phone className="h-4 w-4" />
                    {staff.phoneNumber || 'Phone number unavailable'}
                  </p>
                </div>

                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm text-slate-600">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    Hotel access: all hotel properties
                  </div>
                  <div className="text-xs text-slate-400">Role: RECEPTIONIST</div>
                </div>
              </article>
            ))}
          </>
        )}
      </div>
    </section>
  )
}
