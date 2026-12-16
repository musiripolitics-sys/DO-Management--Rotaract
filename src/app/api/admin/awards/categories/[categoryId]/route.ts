import { NextResponse } from 'next/server'
import { clean, getAdminClient } from '@/lib/projects-server'
import { awardsDbError, isUuid, requireAwardsAdmin, serverError } from '@/lib/awards-server'

type Params = { params: Promise<{ categoryId: string }> }

const notFound = () => NextResponse.json({ error: 'Award category not found' }, { status: 404 })

// PATCH — rename a category.
export async function PATCH(request: Request, { params }: Params) {
  try {
    const { denied } = await requireAwardsAdmin()
    if (denied) return denied
    const { categoryId } = await params
    if (!isUuid(categoryId)) return notFound()

    const name = clean((await request.json()).name)
    if (!name) return NextResponse.json({ error: 'Category name is required.' }, { status: 400 })

    const { data, error } = await getAdminClient()
      .from('award_categories')
      .update({ name })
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
