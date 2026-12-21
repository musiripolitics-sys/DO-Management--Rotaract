import { NextResponse } from 'next/server'
import { clean, getAdminClient } from '@/lib/projects-server'
import { awardsDbError, one, parseEventFields, requireAwardsAdmin, serverError } from '@/lib/awards-server'
import { awardStatus, parseAvenue, type AdminAwardEvent, type AdminNomination } from '@/lib/awards'

// GET — every awards event with its categories and all clubs' nominations.
export async function GET() {
  try {
    const { denied } = await requireAwardsAdmin()
    if (denied) return denied

    const { data, error } = await getAdminClient()
      .from('award_events')
      .select(
        `id, title, description, opens_on, closes_on, half_start,
         award_categories(id, name, avenue,
           award_nominations(id, nominated_at, preference,
             clubs:club_id(name),
             nominator:nominated_by(full_name),
             project:project_id(project_name, project_date, avenue, beneficiaries, drive_folder_url)))`,
      )
      .order('closes_on', { ascending: false })
      .order('sort_order', { referencedTable: 'award_categories' })
      .order('created_at', { referencedTable: 'award_categories' })
    if (error) return awardsDbError(error)

    const events: AdminAwardEvent[] = (data ?? []).map((e) => {
      const categories = e.award_categories.map((c) => ({
        id: c.id,
        name: c.name,
        avenue: c.avenue,
        nominations: c.award_nominations
          .map((n) => ({
            id: n.id,
            nominated_at: n.nominated_at,
            preference: n.preference as AdminNomination['preference'],
            club_name: one(n.clubs as { name?: string } | null)?.name ?? 'Unknown club',
            nominated_by_name: one(n.nominator as { full_name?: string } | null)?.full_name ?? null,
            project: one(n.project as unknown as AdminNomination['project'])!,
          }))
          .sort((a, b) => a.club_name.localeCompare(b.club_name) || a.preference - b.preference),
      }))
      return {
        id: e.id,
        title: e.title,
        description: e.description,
        opens_on: e.opens_on,
        closes_on: e.closes_on,
        half_start: e.half_start,
        status: awardStatus(e),
        clubCount: new Set(categories.flatMap((c) => c.nominations.map((n) => n.club_name))).size,
        categories,
      }
    })

    return NextResponse.json({ events })
  } catch (error: unknown) {
    return serverError(error)
  }
}

// POST — create an awards event together with its categories.
export async function POST(request: Request) {
  try {
    const { session, denied } = await requireAwardsAdmin()
    if (denied) return denied

    const body = await request.json()
    const { fields, error: invalid } = parseEventFields(body)
    if (!fields) return NextResponse.json({ error: invalid }, { status: 400 })
    // [{ name, avenue }] — blank names are skipped; avenue null = any avenue.
    const categories: { name: string; avenue: string | null }[] = []
    for (const item of Array.isArray(body.categories) ? body.categories : []) {
      const name = clean(item?.name)
      if (!name) continue
      const parsed = parseAvenue(item?.avenue)
      if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
      categories.push({ name, avenue: parsed.avenue })
    }
    if (categories.length === 0) {
      return NextResponse.json({ error: 'Add at least one category.' }, { status: 400 })
    }

    const supabase = getAdminClient()
    const { data: event, error } = await supabase
      .from('award_events')
      .insert({ ...fields, created_by: session.profileId })
      .select('id')
      .single()
    if (error) return awardsDbError(error)

    const { error: categoryError } = await supabase
      .from('award_categories')
      .insert(categories.map((c, i) => ({ event_id: event.id, ...c, sort_order: i })))
    if (categoryError) {
      // Don't leave an event without categories behind.
      await supabase.from('award_events').delete().eq('id', event.id)
      return awardsDbError(categoryError)
    }

    return NextResponse.json({ success: true, id: event.id })
  } catch (error: unknown) {
    return serverError(error)
  }
}
