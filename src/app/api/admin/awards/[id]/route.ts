import { NextResponse } from 'next/server'
import { clean, getAdminClient } from '@/lib/projects-server'
import { parseAvenue } from '@/lib/awards'
import { awardsDbError, isUuid, parseEventFields, requireAwardsAdmin, serverError } from '@/lib/awards-server'

type Params = { params: Promise<{ id: string }> }

const notFound = () => NextResponse.json({ error: 'Awards event not found' }, { status: 404 })

// PATCH — edit the title, note, half-year, or nomination window.
export async function PATCH(request: Request, { params }: Params) {
  try {
    const { denied } = await requireAwardsAdmin()
    if (denied) return denied
    const { id } = await params
    if (!isUuid(id)) return notFound()

    const { fields, error: invalid } = parseEventFields(await request.json())
    if (!fields) return NextResponse.json({ error: invalid }, { status: 400 })

    const supabase = getAdminClient()
    const { data: current, error: currentError } = await supabase
      .from('award_events')
      .select('half_start, award_categories(award_nominations(id))')
      .eq('id', id)
      .maybeSingle()
    if (currentError) return awardsDbError(currentError)
    if (!current) return notFound()
    // Nominations were picked from the current half-year's projects.
    if (
      current.half_start !== fields.half_start &&
      current.award_categories.some((c) => c.award_nominations.length > 0)
    ) {
      return NextResponse.json(
        { error: 'Clubs have already nominated, so the half-year can’t be changed.' },
        { status: 409 },
      )
    }

    const { data, error } = await supabase
      .from('award_events')
      .update(fields)
      .eq('id', id)
      .select('id')
      .maybeSingle()
    if (error) return awardsDbError(error)
    return data ? NextResponse.json({ success: true }) : notFound()
  } catch (error: unknown) {
    return serverError(error)
  }
}

// POST — add a category to the event.
export async function POST(request: Request, { params }: Params) {
  try {
    const { denied } = await requireAwardsAdmin()
    if (denied) return denied
    const { id } = await params
    if (!isUuid(id)) return notFound()

    const body = await request.json()
    const name = clean(body.name)
    if (!name) return NextResponse.json({ error: 'Category name is required.' }, { status: 400 })
    const parsed = parseAvenue(body.avenue)
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const supabase = getAdminClient()
    const { data: last, error: lastError } = await supabase
      .from('award_categories')
      .select('sort_order')
      .eq('event_id', id)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (lastError) return awardsDbError(lastError)

    const { error } = await supabase
      .from('award_categories')
      .insert({ event_id: id, name, avenue: parsed.avenue, sort_order: (last?.sort_order ?? -1) + 1 })
    if (error) return error.code === '23503' ? notFound() : awardsDbError(error)
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return serverError(error)
  }
}

// DELETE — remove the event with its categories and nominations.
export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { denied } = await requireAwardsAdmin()
    if (denied) return denied
    const { id } = await params
    if (!isUuid(id)) return notFound()

    const { error } = await getAdminClient().from('award_events').delete().eq('id', id)
    if (error) return awardsDbError(error)
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return serverError(error)
  }
}
