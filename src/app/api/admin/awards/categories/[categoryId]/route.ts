import { NextResponse } from 'next/server'
import { clean, getAdminClient } from '@/lib/projects-server'
import { parseAvenue } from '@/lib/awards'
import { awardsDbError, isUuid, requireAwardsAdmin, serverError } from '@/lib/awards-server'

type Params = { params: Promise<{ categoryId: string }> }

const notFound = () => NextResponse.json({ error: 'Award category not found' }, { status: 404 })

// PATCH — rename a category or change its avenue.
export async function PATCH(request: Request, { params }: Params) {
  try {
    const { denied } = await requireAwardsAdmin()
    if (denied) return denied
    const { categoryId } = await params
    if (!isUuid(categoryId)) return notFound()

    const body = await request.json()
    const name = clean(body.name)
    if (!name) return NextResponse.json({ error: 'Category name is required.' }, { status: 400 })
    const parsed = parseAvenue(body.avenue)
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const supabase = getAdminClient()
    const { data: current, error: currentError } = await supabase
      .from('award_categories')
      .select('avenue, award_nominations(id)')
      .eq('id', categoryId)
      .maybeSingle()
    if (currentError) return awardsDbError(currentError)
    if (!current) return notFound()
    // Existing nominations were picked under the current avenue rule.
    if (current.avenue !== parsed.avenue && current.award_nominations.length > 0) {
      return NextResponse.json(
        { error: 'Clubs have already nominated in this category, so its avenue can’t be changed.' },
        { status: 409 },
      )
    }

    const { data, error } = await supabase
      .from('award_categories')
      .update({ name, avenue: parsed.avenue })
      .eq('id', categoryId)
      .select('id')
      .maybeSingle()
    if (error) return awardsDbError(error)
    return data ? NextResponse.json({ success: true }) : notFound()
  } catch (error: unknown) {
    return serverError(error)
  }
}

// DELETE — remove a category and its nominations.
export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { denied } = await requireAwardsAdmin()
    if (denied) return denied
    const { categoryId } = await params
    if (!isUuid(categoryId)) return notFound()

    const { error } = await getAdminClient().from('award_categories').delete().eq('id', categoryId)
    if (error) return awardsDbError(error)
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return serverError(error)
  }
}
