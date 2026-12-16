import 'server-only'
import { getSession } from '@/lib/session'
import { getAdminClient } from '@/lib/projects-server'

/* ────────────────────────────────────────────────────────────────
 * DRC booking access. A club's President and Secretary share ONE
 * booking per DRC event: either can create it, and either can edit
 * or cancel it. Scope is resolved through the booker's club_id.
 * ────────────────────────────────────────────────────────────── */

export type ClubOfficer = {
  id: string
  full_name: string | null
  email: string | null
  phone_number: string | null
  designation: string | null
  club_id: string | null
  club_name: string | null
  role: 'president' | 'secretary'
}

/** The signed-in President or Secretary, or null for anyone else. */
export async function getClubOfficer(): Promise<ClubOfficer | null> {
  const session = await getSession()
  if (!session?.email) return null
  if (session.role !== 'president' && session.role !== 'secretary') return null

  const { data: profile } = await getAdminClient()
    .from('profiles')
    .select('id, full_name, email, phone_number, designation, club_id, clubs:club_id(name)')
    .ilike('email', session.email)
    .maybeSingle()
  if (!profile) return null

  const { clubs, ...rest } = profile
  const c = Array.isArray(clubs) ? clubs[0] : clubs
  return {
    ...rest,
    club_name: (c as { name?: string } | null)?.name ?? null,
    role: session.role,
  }
}

export type ClubBooking = {
  id: string
  event_id: string
  booked_by: string
  booked_by_name: string | null
  club_name: string
  attendee_count: number
  contact_name: string | null
  contact_phone: string | null
  notes: string | null
  created_at: string
}

/**
 * Bookings held by the officer's club (optionally for one event or one
 * booking id), oldest first. Officers with no linked club only see their own.
 */
export async function clubBookings(
  officer: ClubOfficer,
  filter: { eventId?: string; bookingId?: string } = {},
): Promise<ClubBooking[]> {
  let query = getAdminClient()
    .from('drc_bookings')
    .select(
      'id, event_id, booked_by, club_name, attendee_count, contact_name, contact_phone, notes, created_at, booker:booked_by!inner(full_name, club_id)',
    )
    .order('created_at', { ascending: true })

  query = officer.club_id
    ? query.eq('booker.club_id', officer.club_id)
    : query.eq('booked_by', officer.id)
  if (filter.eventId) query = query.eq('event_id', filter.eventId)
  if (filter.bookingId) query = query.eq('id', filter.bookingId)

  const { data, error } = await query
  if (error) throw new Error(error.message)

  return (data ?? []).map(({ booker, ...b }) => {
    const who = (Array.isArray(booker) ? booker[0] : booker) as { full_name?: string } | null
    return { ...b, booked_by_name: who?.full_name ?? null }
  })
}
