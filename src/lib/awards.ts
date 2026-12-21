/* ────────────────────────────────────────────────────────────────
 * Half-Yearly Awards — shared types + nomination-window maths.
 * Client-safe (no server-only imports). Dates are 'YYYY-MM-DD' and
 * read in IST; both ends of the window are inclusive.
 * ────────────────────────────────────────────────────────────── */

import { addMonths, PROJECT_AVENUES, REPORTING_START_MONTH } from '@/lib/projects'

export type AwardStatus = 'upcoming' | 'open' | 'closed'

export type Preference = 1 | 2
export const PREFERENCES: Preference[] = [1, 2]
export const preferenceLabel = (p: Preference) => (p === 1 ? '1st preference' : '2nd preference')

export type ClubNomination = {
  preference: Preference
  project_id: string
  project_name: string
  nominated_by_name: string | null
}

/** What a club officer sees for one category. */
export type ClubAwardCategory = {
  id: string
  name: string
  avenue: string | null // null = any avenue
  /** The club's picks, 1st preference first. */
  nominations: ClubNomination[]
}

export type ClubAwardEvent = {
  id: string
  title: string
  description: string | null
  opens_on: string
  closes_on: string
  half_start: string // 'YYYY-01-01' or 'YYYY-07-01'
  status: AwardStatus
  categories: ClubAwardCategory[]
}

export type AwardProjectOption = {
  id: string
  project_name: string
  report_month: string
  avenue: string | null
}

export type AdminNomination = {
  id: string
  nominated_at: string
  preference: Preference
  club_name: string
  nominated_by_name: string | null
  project: {
    project_name: string
    project_date: string | null
    avenue: string | null
    beneficiaries: number | null
    drive_folder_url: string | null
  }
}

export type AdminAwardEvent = Omit<ClubAwardEvent, 'categories'> & {
  clubCount: number
  categories: { id: string; name: string; avenue: string | null; nominations: AdminNomination[] }[]
}

/** Today's calendar date in IST. */
export function todayIST(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10)
}

export function awardStatus(
  e: { opens_on: string; closes_on: string },
  today: string = todayIST(),
): AwardStatus {
  if (today < e.opens_on) return 'upcoming'
  return today > e.closes_on ? 'closed' : 'open'
}

/** "31 Dec 2026" — formatted without a timezone shift. */
export function formatAwardDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/* ── Half-years: Jan–Jun and Jul–Dec, keyed by their first day ──── */

export function halfStartOf(date: string): string {
  return `${date.slice(0, 4)}-${Number(date.slice(5, 7)) <= 6 ? '01' : '07'}-01`
}

/** First month after the half-year. */
export const halfEnd = (halfStart: string): string => addMonths(halfStart, 6)

/** "Jul – Dec 2026" */
export function halfLabel(halfStart: string): string {
  return `${halfStart.slice(5, 7) === '01' ? 'Jan – Jun' : 'Jul – Dec'} ${halfStart.slice(0, 4)}`
}

/** Was a project with this report month done in the half-year? */
export const inHalf = (reportMonth: string, halfStart: string): boolean =>
  reportMonth >= halfStart && reportMonth < halfEnd(halfStart)

/** Half-years to offer: next one back to when reporting began. */
export function halfOptions(today: string = todayIST()): string[] {
  const out: string[] = []
  const first = halfStartOf(REPORTING_START_MONTH)
  for (let h = halfEnd(halfStartOf(today)); h >= first; h = addMonths(h, -6)) out.push(h)
  return out
}

/* ── Avenue-limited categories ─────────────────────────────────── */

/** A category's avenue from user input: one of PROJECT_AVENUES, or null for any. */
export function parseAvenue(v: unknown): { avenue: string | null } | { error: string } {
  if (v === null || v === undefined || v === '') return { avenue: null }
  return (PROJECT_AVENUES as readonly unknown[]).includes(v)
    ? { avenue: v as string }
    : { error: 'Choose a valid avenue.' }
}

/** Can a project with this avenue be nominated for the category? */
export const avenueMatches = (projectAvenue: string | null, categoryAvenue: string | null) =>
  categoryAvenue === null || projectAvenue === categoryAvenue

export const isDateString = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v)
