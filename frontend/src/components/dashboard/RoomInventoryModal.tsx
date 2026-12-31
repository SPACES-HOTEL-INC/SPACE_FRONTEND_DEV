import { useEffect, useMemo, useState } from 'react'
import { BedDouble, CalendarDays, Loader2, X } from 'lucide-react'
import type { RoomType } from '../../types'
import {
  createRoomUnavailability,
  deleteRoomUnavailability,
  fetchRoomUnavailability,
  type RoomUnavailability,
} from '../../lib/api'

interface RoomInventoryModalProps {
  room: RoomType | null
  onClose: () => void
}

function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function isActiveBlock(block: RoomUnavailability): boolean {
  return !['cancelled', 'canceled', 'released', 'inactive', 'deleted'].includes(
    String(block.status).toLowerCase(),
  )
}

export default function RoomInventoryModal({ room, onClose }: RoomInventoryModalProps) {
  const today = localDateString(new Date())
  const tomorrowDate = new Date()
  tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const tomorrow = localDateString(tomorrowDate)
  const [checkIn, setCheckIn] = useState(today)
  const [checkOut, setCheckOut] = useState(tomorrow)
  const [quantity, setQuantity] = useState(1)
  const [blocks, setBlocks] = useState<RoomUnavailability[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [releasingId, setReleasingId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!room) return
    let mounted = true
    setBlocks([])
    setError('')
    setLoading(true)
    fetchRoomUnavailability(room.id)
      .then((nextBlocks) => {
        if (mounted) setBlocks(nextBlocks)
      })
      .catch((loadError: unknown) => {
        if (mounted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load room blocks.')
        }
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [room])

  const activeBlocks = useMemo(() => blocks.filter(isActiveBlock), [blocks])
  const blockedUnits = activeBlocks.reduce((total, block) => {
    const overlaps = block.check_in_date < checkOut && block.check_out_date > checkIn
    const blockQuantity = Number(block.quantity)
    return overlaps && Number.isFinite(blockQuantity) ? total + Math.max(0, blockQuantity) : total
  }, 0)
  const totalUnits = Math.max(0, Number(room?.inventory) || 0)
  const availableUnits = Math.max(0, totalUnits - blockedUnits)

  const refreshBlocks = async () => {
    if (!room) return
    const nextBlocks = await fetchRoomUnavailability(room.id)
    setBlocks(nextBlocks)
  }

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!room) return
    const requestedQuantity = Number(quantity)
    if (checkOut <= checkIn) {
      setError('Check-out must be after check-in.')
      return
    }
    if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > availableUnits) {
      setError(`Enter a quantity between 1 and ${availableUnits}.`)
      return
    }

    setSaving(true)
    setError('')
    try {
      await createRoomUnavailability(room.id, {
        check_in_date: checkIn,
        check_out_date: checkOut,
        quantity: requestedQuantity,
      })
      await refreshBlocks()
      setQuantity(1)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this room block.')
    } finally {
      setSaving(false)
    }
  }

  const handleRelease = async (blockId: string) => {
    if (!room) return
    setReleasingId(blockId)
    setError('')
    try {
      await deleteRoomUnavailability(room.id, blockId)
      await refreshBlocks()
    } catch (releaseError) {
      setError(releaseError instanceof Error ? releaseError.message : 'Could not release this room block.')
    } finally {
      setReleasingId(null)
    }
  }

  if (!room) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving && !releasingId) onClose()
    }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-inventory-title"
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-card-lg"
      >
        <header className="flex items-start justify-between border-b border-line px-5 py-5 sm:px-7">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-600/10 text-brand-700">
              <BedDouble className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Room inventory</p>
              <h2 id="room-inventory-title" className="truncate text-lg font-bold text-ink">{room.title || room.name}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close inventory manager"
            disabled={saving || Boolean(releasingId)}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-6 p-5 sm:p-7">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { label: 'Total units', value: totalUnits, tone: 'text-ink' },
              { label: 'Blocked units', value: blockedUnits, tone: 'text-amber-700' },
              { label: 'Available for guests', value: availableUnits, tone: 'text-emerald-700' },
            ].map((summary) => (
              <div key={summary.label} className="rounded-xl border border-line bg-slate-50 px-3 py-3">
                <p className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-400 sm:text-[11px]">{summary.label}</p>
                <p className={`mt-1 text-xl font-extrabold ${summary.tone}`}>{summary.value}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleSave} className="rounded-2xl border border-line p-4 sm:p-5">
            <h3 className="text-sm font-bold text-ink">Block Walk-In Units</h3>
            <p className="mt-1 text-xs text-slate-500">Remove units from online availability for the selected stay dates.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">
                Check-in date
                <span className="relative mt-1.5 block">
                  <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="date"
                    required
                    value={checkIn}
                    onChange={(event) => setCheckIn(event.target.value)}
                    className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-2 text-sm text-ink focus-ring"
                  />
                </span>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Check-out date
                <span className="relative mt-1.5 block">
                  <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="date"
                    required
                    min={checkIn}
                    value={checkOut}
                    onChange={(event) => setCheckOut(event.target.value)}
                    className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-2 text-sm text-ink focus-ring"
                  />
                </span>
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                Quantity
                <input
                  type="number"
                  min={availableUnits > 0 ? 1 : 0}
                  max={availableUnits}
                  step={1}
                  value={quantity}
                  onChange={(event) => setQuantity(Number(event.target.value))}
                  disabled={availableUnits === 0}
                  className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink focus-ring disabled:bg-slate-50"
                />
                <span className="mt-1 block font-normal text-slate-400">Up to {availableUnits} units available for these dates.</span>
              </label>
            </div>
            {error && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">{error}</p>
            )}
            <button
              type="submit"
              disabled={saving || loading || availableUnits < 1}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? 'Saving block…' : 'Save Block'}
            </button>
          </form>

          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">Active Staff Blocks</h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{activeBlocks.length}</span>
            </div>
            {loading ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-line p-4 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading room blocks…
              </div>
            ) : activeBlocks.length > 0 ? (
              <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
                {activeBlocks.map((block) => (
                  <li key={block.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{Number(block.quantity) || 0} {Number(block.quantity) === 1 ? 'unit' : 'units'} blocked</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500" title={`${block.check_in_date} to ${block.check_out_date}`}>
                        {formatDate(block.check_in_date)} – {formatDate(block.check_out_date)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRelease(block.id)}
                      disabled={Boolean(releasingId)}
                      className="shrink-0 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                    >
                      {releasingId === block.id ? 'Releasing…' : 'Release'}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-slate-500">
                {error && !blocks.length ? 'Room blocks could not be loaded.' : 'No active staff blocks for this room.'}
              </p>
            )}
          </section>
        </div>
      </section>
    </div>
  )
}
