import 'server-only'
import { NextResponse } from 'next/server'
import { getSession, hasAccess, AWARDS_TIER, type Session } from '@/lib/session'
import { isMissingTable } from '@/lib/registrations-server'
import { clean } from '@/lib/projects-server'
import { halfStartOf, isDateString } from '@/lib/awards'

type AdminGate =
  | { session: Session; denied?: undefined }
  | { session?: undefined; denied: NextResponse }

/** Super admin + DRR only. */
export async function requireAwardsAdmin(): Promise<AdminGate> {
  const session = await getSession()
  if (!session) {
    return { denied: NextResponse.json({ error: 'Not signed in' }, { status: 401 }) }
  }
  if (!hasAccess(session.role, AWARDS_TIER)) {
    return {
      denied: NextResponse.json(
        { error: 'Only the super admin and DRR can manage awards.' },
        { status: 403 },
      ),
    }
  }
  return { session }
}

/** Validate the fields shared by creating and editing an awards event. */
export function parseEventFields(body: Record<string, unknown>) {
  const title = clean(body.title)
  const { opens_on, closes_on, half_start } = body
  if (!title) return { error: 'Title is required.' }
  if (!isDateString(half_start) || halfStartOf(half_start) !== half_start) {
    return { error: 'Choose the half-year being awarded.' }
  }
  if (!isDateString(opens_on) || !isDateString(closes_on)) {
    return { error: 'Choose opening and closing dates.' }
  }
  if (closes_on < opens_on) {
    return { error: 'Closing date must be on or after the opening date.' }
  }
  return { fields: { title, description: clean(body.description), opens_on, closes_on, half_start } }
}

/** DB error → response, pointing at the migration when it hasn't been run. */
export function awardsDbError(err: { code?: string; message: string }): NextResponse {
  if (isMissingTable(err) || /half_start/.test(err.message)) {
    return NextResponse.json(
      { error: 'Awards are not set up yet — run supabase/schema_awards.sql in Supabase.' },
      { status: 503 },
    )
  }
  return NextResponse.json({ error: err.message }, { status: 500 })
}

export function serverError(error: unknown): NextResponse {
  return NextResponse.json(
    { error: error instanceof Error ? error.message : 'Internal Server Error' },
    { status: 500 },
  )
}

export const one = <T,>(v: T | T[] | null | undefined): T | null =>
  Array.isArray(v) ? (v[0] ?? null) : (v ?? null)

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
