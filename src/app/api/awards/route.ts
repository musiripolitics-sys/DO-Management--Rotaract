import { NextResponse } from 'next/server'
import { getAdminClient, requireReporter } from '@/lib/projects-server'
import { awardsDbError, isUuid, one, serverError } from '@/lib/awards-server'
import { avenueMatches, awardStatus, formatAwardDate, halfLabel, inHalf, type ClubAwardEvent, type ClubNomination, type Preference } from '@/lib/awards'

// GET — awards events with this club's nominations, plus the club's projects.
export async function GET() {
  try {
    const { profile: me, denied } = await requireReporter()
    if (denied) return NextResponse.json({ error: denied.error }, { status: denied.status })

    const supabase = getAdminClient()
    const [eventsRes, nominationsRes, projectsRes] = await Promise.all([
      supabase
        .from('award_events')
        .select('id, title, description, opens_on, closes_on, half_start, award_categories(id, name, avenue)')
        .order('closes_on', { ascending: false })
        .order('sort_order', { referencedTable: 'award_categories' })
        .order('created_at', { referencedTable: 'award_categories' }),
      supabase
        .from('award_nominations')
        .select('category_id, preference, project_id, project:project_id(project_name), nominator:nominated_by(full_name)')
        .eq('club_id', me.club_id),
      supabase
        .from('club_projects')
        .select('id, project_name, report_month, avenue')
        .eq('club_id', me.club_id)
        .order('report_month', { ascending: false })
        .order('project_name'),
    ])
    const failed = eventsRes.error ?? nominationsRes.error ?? projectsRes.error
    if (failed) return awardsDbError(failed)

    const mine = new Map<string, ClubNomination[]>()
    for (const n of nominationsRes.data ?? []) {
      mine.set(n.category_id, [
        ...(mine.get(n.category_id) ?? []),
        {
          preference: n.preference as Preference,
          project_id: n.project_id,
          project_name: one(n.project as { project_name?: string } | null)?.project_name ?? 'Project',
          nominated_by_name: one(n.nominator as { full_name?: string } | null)?.full_name ?? null,
        },
      ])
    }
    const events: ClubAwardEvent[] = (eventsRes.data ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      opens_on: e.opens_on,
      closes_on: e.closes_on,
      half_start: e.half_start,
      status: awardStatus(e),
      categories: e.award_categories.map((c) => ({
        id: c.id,
        name: c.name,
        avenue: c.avenue,
        nominations: (mine.get(c.id) ?? []).sort((a, b) => a.preference - b.preference),
      })),
    }))

    return NextResponse.json({ profile: me, events, projects: projectsRes.data ?? [] })
  } catch (error: unknown) {
    return serverError(error)
  }
}

// PUT — set (or clear, with project_id: null) the club's 1st or 2nd pick for a category.
export async function PUT(request: Request) {
  try {
    const { profile: me, denied } = await requireReporter()
    if (denied) return NextResponse.json({ error: denied.error }, { status: denied.status })

    const { category_id, project_id, preference } = await request.json()
    if (
      !isUuid(category_id) ||
      (project_id !== null && !isUuid(project_id)) ||
      (preference !== 1 && preference !== 2)
    ) {
      return NextResponse.json({ error: 'Choose a category and a project.' }, { status: 400 })
    }

    const supabase = getAdminClient()
    const { data: category, error: categoryError } = await supabase
      .from('award_categories')
      .select('id, avenue, event:event_id(opens_on, closes_on, half_start)')
      .eq('id', category_id)
      .maybeSingle()
    if (categoryError) return awardsDbError(categoryError)
    const event = one(
      category?.event as unknown as { opens_on: string; closes_on: string; half_start: string } | null,
    )
    if (!event) return NextResponse.json({ error: 'Award category not found' }, { status: 404 })

    const status = awardStatus(event)
    if (status !== 'open') {
      return NextResponse.json(
        {
          error:
            status === 'upcoming'
              ? `Nominations open on ${formatAwardDate(event.opens_on)}.`
              : `Nominations closed on ${formatAwardDate(event.closes_on)}.`,
        },
        { status: 403 },
      )
    }

    const { data: picks, error: picksError } = await supabase
      .from('award_nominations')
      .select('id, preference, project_id')
      .eq('category_id', category_id)
      .eq('club_id', me.club_id)
    if (picksError) return awardsDbError(picksError)
    const first = picks?.find((p) => p.preference === 1)
    const second = picks?.find((p) => p.preference === 2)

    if (project_id === null) {
      const removing = preference === 1 ? first : second
      if (removing) {
        const { error } = await supabase.from('award_nominations').delete().eq('id', removing.id)
        if (error) return awardsDbError(error)
      }
      // Removing the 1st choice moves the 2nd up, so a 1st always exists.
      if (preference === 1 && second) {
        const { error } = await supabase.from('award_nominations').update({ preference: 1 }).eq('id', second.id)
        if (error) return awardsDbError(error)
      }
      return NextResponse.json({ success: true })
    }

    if (preference === 2 && !first) {
      return NextResponse.json({ error: 'Choose your 1st preference first.' }, { status: 400 })
    }
    const other = preference === 1 ? second : first
    if (other?.project_id === project_id) {
      return NextResponse.json(
        { error: 'This project is already your other preference. Pick a different one.' },
        { status: 400 },
      )
    }

    // Clubs can only nominate their own projects, from the half-year being awarded.
    const { data: project, error: projectError } = await supabase
      .from('club_projects')
      .select('id, report_month, avenue')
      .eq('id', project_id)
      .eq('club_id', me.club_id)
      .maybeSingle()
    if (projectError) return awardsDbError(projectError)
    if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    if (!inHalf(project.report_month, event.half_start)) {
      return NextResponse.json(
        { error: `Only projects reported for ${halfLabel(event.half_start)} can be nominated.` },
        { status: 400 },
      )
    }
    if (!avenueMatches(project.avenue, category!.avenue)) {
      return NextResponse.json(
        { error: `This category is only for ${category!.avenue} projects.` },
        { status: 400 },
      )
    }

    const { error } = await supabase.from('award_nominations').upsert(
      {
        category_id,
        club_id: me.club_id,
        project_id,
        preference,
        nominated_by: me.id,
        nominated_at: new Date().toISOString(),
      },
      { onConflict: 'category_id,club_id,preference' },
    )
    if (error) return awardsDbError(error)
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return serverError(error)
  }
}
