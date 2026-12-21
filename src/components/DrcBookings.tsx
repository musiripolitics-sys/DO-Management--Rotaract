'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Trash2,
  TriangleAlert,
  User,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

/* ────────────────────────────────────────────────────────────────
 * DRC slot booking — shared by the President and Secretary portals.
 * The club holds one booking per event and either officer can manage
 * it. Pass `initial` when the page has already loaded /api/drc.
 * ────────────────────────────────────────────────────────────── */

type Profile = {
  id: string
  full_name: string | null
  club_name: string | null
  phone_number: string | null
}

export type DRCEvent = {
  id: string
  name: string
  location: string | null
  event_date: string
  start_time: string
  booking_closed?: boolean
  booked: boolean
  booking: {
    id: string
    booked_by: string
    booked_by_name: string | null
    club_name: string
    attendee_count: number
    contact_name: string | null
    contact_phone: string | null
    notes: string | null
    created_at: string
  } | null
}

type ChiefContact = { name: string; phone: string | null }

type BookingForm = {
  club_name: string
  attendee_count: string
  contact_name: string
  contact_phone: string
  notes: string
}

export type DrcData = {
  profile: Profile
  events: DRCEvent[]
  chiefContact: ChiefContact | null
}

const EMPTY_FORM: BookingForm = {
  club_name: '',
  attendee_count: '',
  contact_name: '',
  contact_phone: '',
  notes: '',
}

export default function DrcBookings({
  initial,
  onEventsChange,
}: {
  initial?: DrcData
  /** Told whenever the event list reloads (e.g. after a booking). */
  onEventsChange?: (events: DRCEvent[]) => void
}) {
  const [profile, setProfile] = useState<Profile | null>(initial?.profile ?? null)
  const [events, setEvents] = useState<DRCEvent[]>(initial?.events ?? [])
  const [loading, setLoading] = useState(!initial)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [bookingEvent, setBookingEvent] = useState<DRCEvent | null>(null)
  const [bookingLoading, setBookingLoading] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<DRCEvent | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [chiefContact, setChiefContact] = useState<ChiefContact | null>(initial?.chiefContact ?? null)
  const [form, setForm] = useState<BookingForm>(EMPTY_FORM)

  const isEditMode = Boolean(bookingEvent?.booked && bookingEvent.booking)

  function openBooking(event: DRCEvent) {
    // Locked events never open the dialog (button is disabled; belt-and-braces).
    if (event.booking_closed) return
    // If already booked, prefill with existing values; otherwise prefill with profile defaults
    if (event.booked && event.booking) {
      setForm({
        club_name: event.booking.club_name,
        attendee_count: String(event.booking.attendee_count),
        contact_name: event.booking.contact_name ?? profile?.full_name ?? '',
        contact_phone: event.booking.contact_phone ?? profile?.phone_number ?? '',
        notes: event.booking.notes ?? '',
      })
    } else {
      setForm({
        club_name: profile?.club_name ?? '',
        attendee_count: '',
        contact_name: profile?.full_name ?? '',
        contact_phone: profile?.phone_number ?? '',
        notes: '',
      })
    }
    setBookingEvent(event)
  }

  async function refreshEvents() {
    const res = await fetch('/api/drc')
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load DRC events')
    setProfile(data.profile)
    setEvents(data.events ?? [])
    onEventsChange?.(data.events ?? [])
    setChiefContact(data.chiefContact ?? null)
  }

  async function handleBook(e: React.FormEvent) {
    e.preventDefault()
    if (!bookingEvent) return
    setBookingLoading(true)
    try {
      // PATCH if editing existing booking, POST if creating new
      const isEditing = bookingEvent.booked && bookingEvent.booking
      const url = isEditing
        ? `/api/drc/${bookingEvent.booking!.id}`
        : '/api/drc'
      const method = isEditing ? 'PATCH' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEditing ? {} : { event_id: bookingEvent.id }),
          club_name: form.club_name,
          attendee_count: Number(form.attendee_count),
          contact_name: form.contact_name,
          contact_phone: form.contact_phone,
          notes: form.notes || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Booking failed')
      toast.success(isEditing ? 'Booking updated!' : 'Successfully booked!')
      setBookingEvent(null)
      await refreshEvents()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Booking failed')
    } finally {
      setBookingLoading(false)
    }
  }

  async function handleCancelBooking() {
    if (!cancelTarget?.booking) return
    setCancelling(true)
    try {
      const res = await fetch(`/api/drc/${cancelTarget.booking.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Cancel failed')
      toast.success(`Booking for "${cancelTarget.name}" cancelled.`)
      setCancelTarget(null)
      setBookingEvent(null)
      await refreshEvents()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancel failed')
    } finally {
      setCancelling(false)
    }
  }

  useEffect(() => {
    if (initial) return
    refreshEvents()
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load DRC events'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const formatDate = (date: string, time: string) => {
    const d = new Date(time)
    return `${new Date(date).toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  }

  return (
    <>
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <div className="flex items-center gap-3 mb-5">
            <div className="w-9 h-9 rounded-xl bg-[#2D9DDB]/15 flex items-center justify-center ring-1 ring-[#2D9DDB]/25 shrink-0">
              <Calendar className="w-4 h-4 text-[#2D9DDB]" />
            </div>
            <div>
              <h2 className="font-bold text-lg leading-none">DRC Events</h2>
              <p className="text-xs text-white/40 mt-0.5">
                Register your club for District Rotaract Conference events
              </p>
            </div>
          </div>

          {loadError ? (
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-6 text-sm text-amber-200">
              {loadError}
            </div>
          ) : loading ? (
            <div className="flex justify-center rounded-2xl border border-white/8 bg-white/[0.03] p-12">
              <Loader2 className="w-6 h-6 text-white/30 animate-spin" />
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-12 text-center">
              <Calendar className="w-10 h-10 text-white/15 mx-auto mb-3" />
              <p className="text-white/40 text-sm">
                No DRC events scheduled yet — check back soon.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((ev, i) => (
                <motion.div
                  key={ev.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.15 + i * 0.07 }}
                  className={`flex items-center gap-4 rounded-2xl border p-5 transition-all ${
                    ev.booked
                      ? 'border-[#2D9DDB]/30 bg-[#2D9DDB]/5'
                      : 'border-white/8 bg-white/[0.03] hover:border-white/15'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-semibold text-white">{ev.name}</span>
                      {ev.booked && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.15em] bg-[#2D9DDB]/20 text-[#2D9DDB] px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          Booked
                        </span>
                      )}
                      {ev.booking_closed && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.15em] bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-full">
                          <Lock className="w-2.5 h-2.5" />
                          Booking closed
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-white/40">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDate(ev.event_date, ev.start_time)}
                      </span>
                      {ev.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {ev.location}
                        </span>
                      )}
                    </div>
                    {ev.booked && ev.booking && (
                      <p className="text-xs text-white/30 mt-1.5">
                        {ev.booking.attendee_count}{' '}
                        {ev.booking.attendee_count === 1 ? 'attendee' : 'attendees'} ·{' '}
                        {ev.booking.club_name}
                        {ev.booking.booked_by !== profile?.id && ev.booking.booked_by_name
                          ? ` · booked by ${ev.booking.booked_by_name}`
                          : ''}
                      </p>
                    )}
                    {ev.booking_closed && (
                      <p className="text-xs text-amber-300/90 mt-1.5 flex items-start gap-1.5">
                        <Lock className="w-3 h-3 mt-0.5 shrink-0" />
                        <span>
                          Slot booking is closed — contact the Chief Sergeant
                          {chiefContact ? (
                            <>
                              , <span className="font-semibold">{chiefContact.name}</span>
                              {chiefContact.phone && (
                                <>
                                  {' '}·{' '}
                                  <a href={`tel:${chiefContact.phone}`} className="underline hover:text-amber-200">
                                    {chiefContact.phone}
                                  </a>
                                </>
                              )}
                            </>
                          ) : null}
                          {ev.booked ? ', for any changes to your booking.' : ', to book a slot.'}
                        </span>
                      </p>
                    )}
                  </div>
                  {ev.booking_closed ? (
                    <button
                      disabled
                      className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-white/35 border border-white/10 px-4 py-2 rounded-xl cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {ev.booked ? 'Locked' : 'Closed'}
                    </button>
                  ) : ev.booked ? (
                    <button
                      onClick={() => openBooking(ev)}
                      className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-[#2D9DDB] hover:text-white border border-[#2D9DDB]/30 hover:border-[#2D9DDB]/70 hover:bg-[#2D9DDB]/15 px-3 py-2 rounded-xl transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Manage
                    </button>
                  ) : (
                    <button
                      onClick={() => openBooking(ev)}
                      className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold bg-[#6D28D9] hover:bg-[#5B21B6] text-white px-4 py-2 rounded-xl transition-colors"
                    >
                      Book
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </motion.section>

      {/* ── Booking Modal ── */}
      <Dialog
        open={!!bookingEvent}
        onOpenChange={(open) => {
          if (!open) setBookingEvent(null)
        }}
      >
        <DialogContent className="bg-[#0f0f13] border-white/10 text-white sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-xl flex items-center gap-2">
              {isEditMode ? <><Pencil className="w-4 h-4 text-[#2D9DDB]" /> Manage Booking</> : 'Book Event'}
            </DialogTitle>
            <DialogDescription className="text-white/50">
              {bookingEvent?.name}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleBook} className="space-y-4 pt-1">
            {/* Club Name */}
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-white/50 font-semibold">
                Club Name <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                <input
                  type="text"
                  required
                  placeholder="Rotaract Club of …"
                  value={form.club_name}
                  onChange={(e) => setForm({ ...form, club_name: e.target.value })}
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-white placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/50 transition-all"
                />
              </div>
            </div>

            {/* Attendee Count */}
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-white/50 font-semibold">
                Number of Attendees <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="e.g. 10"
                  value={form.attendee_count}
                  onChange={(e) => setForm({ ...form, attendee_count: e.target.value })}
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-white placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/50 transition-all"
                />
              </div>
            </div>

            {/* Contact Name & Phone */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-white/50 font-semibold">
                  Contact Name
                </label>
                <input
                  type="text"
                  placeholder={profile?.full_name || 'Name'}
                  value={form.contact_name}
                  onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 px-3 text-white placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/50 transition-all"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-white/50 font-semibold">
                  Phone
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                  <input
                    type="tel"
                    placeholder="+91 …"
                    value={form.contact_phone}
                    onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-10 pr-3 text-white placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/50 transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-white/50 font-semibold">
                Notes (Optional)
              </label>
              <div className="relative">
                <FileText className="absolute left-3 top-3 w-4 h-4 text-white/30" />
                <textarea
                  rows={3}
                  placeholder="Any special requirements…"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-white placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/50 transition-all resize-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={bookingLoading}
              className="w-full bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {bookingLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isEditMode ? (
                <>
                  Save Changes
                  <CheckCircle2 className="w-4 h-4" />
                </>
              ) : (
                <>
                  Confirm Booking
                  <CheckCircle2 className="w-4 h-4" />
                </>
              )}
            </button>

            {/* Cancel booking button (edit mode only) */}
            {isEditMode && (
              <button
                type="button"
                onClick={() => setCancelTarget(bookingEvent)}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 text-sm font-medium text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/40 hover:bg-red-500/10 py-2.5 rounded-xl transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Cancel this booking
              </button>
            )}
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Cancel confirmation dialog ── */}
      <Dialog open={!!cancelTarget} onOpenChange={(open) => { if (!open) setCancelTarget(null) }}>
        <DialogContent className="bg-[#0f0f13] border-white/10 text-white sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle className="text-lg flex items-center gap-2 text-red-400">
              <TriangleAlert className="w-5 h-5" />
              Cancel Booking?
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-3">
            <p className="text-sm text-white/75">
              Cancel your club&apos;s booking for{' '}
              <span className="font-semibold text-white">&quot;{cancelTarget?.name}&quot;</span>?
            </p>
            <p className="text-xs text-white/45 bg-white/[0.03] border border-white/8 rounded-xl px-4 py-3">
              {cancelTarget?.booking?.attendee_count} attendees from {cancelTarget?.booking?.club_name} will be removed. You can rebook later if seats are still available.
            </p>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setCancelTarget(null)}
              disabled={cancelling}
              className="flex-1 py-2.5 rounded-xl border border-white/12 text-white/65 hover:text-white hover:border-white/25 text-sm transition-colors"
            >
              Keep booking
            </button>
            <button
              onClick={handleCancelBooking}
              disabled={cancelling}
              className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {cancelling ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Trash2 className="w-3.5 h-3.5" /> Cancel</>}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
