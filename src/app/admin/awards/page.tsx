'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, ExternalLink, FolderOpen, Loader2, Pencil, Plus, Trash2, Trophy, X } from 'lucide-react'
import { PROJECT_AVENUES, periodLabel } from '@/lib/projects'
import { toast } from 'sonner'
import {
  formatAwardDate,
  halfLabel,
  halfOptions,
  halfStartOf,
  todayIST,
  type AdminAwardEvent,
  type AdminNomination,
  type AwardStatus,
} from '@/lib/awards'

/* Half-Yearly Awards manager — super admin + DRR. Create an awards event,
 * manage its categories and dates, and read the clubs' nominations. */

const STATUS: Record<AwardStatus, { label: string; chip: string }> = {
  open: { label: 'Open', chip: 'bg-emerald-100 text-emerald-700' },
  upcoming: { label: 'Upcoming', chip: 'bg-amber-100 text-amber-800' },
  closed: { label: 'Closed', chip: 'bg-[#1A1815]/8 text-[#1A1815]/65' },
}

const inp =
  'w-full bg-white border border-[#1A1815]/15 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/40'
const lbl = 'block text-sm font-medium text-[#1A1815]/75 mb-1.5'
const card = 'bg-white border border-[#1A1815]/8 rounded-2xl'
const iconBtn =
  'w-8 h-8 flex items-center justify-center rounded-lg text-[#1A1815]/50 hover:text-[#6D28D9] hover:bg-[#F5F3FF]'
const primaryBtn =
  'inline-flex items-center justify-center gap-2 bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 text-white text-sm font-semibold rounded-xl px-4 py-2.5 transition-colors'

/** Avenue picker for a category: '' means projects from any avenue. */
function AvenueSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inp} sm:w-56 shrink-0`}>
      <option value="">Any avenue</option>
      {PROJECT_AVENUES.map((a) => (
        <option key={a} value={a}>Only {a}</option>
      ))}
    </select>
  )
}

type CategoryDraft = { name: string; avenue: string }

/** Call the API; toast and return false on failure. */
async function send(url: string, method: string, body?: unknown): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const d = await res.json()
    if (!res.ok) throw new Error(d.error || 'Something went wrong')
    return true
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Something went wrong')
    return false
  }
}

export default function AdminAwardsPage() {
  const [events, setEvents] = useState<AdminAwardEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // null = no form, 'new' = create, otherwise the event being edited
  const [form, setForm] = useState<'new' | AdminAwardEvent | null>(null)

  const load = async () => {
    try {
      const res = await fetch('/api/admin/awards')
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Could not load awards')
      setEvents(d.events)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load awards')
    }
  }
  useEffect(() => {
    load()
  }, [])

  const saved = () => {
    setForm(null)
    load()
  }

  return (
    <div className="p-6 lg:p-10 space-y-6 max-w-5xl">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight">Half-Yearly Awards</h1>
          <p className="text-sm text-[#1A1815]/60 mt-1 max-w-xl">
            Presidents and secretaries nominate a 1st and 2nd preference project per category while nominations are open. Open a nomination to see the full project report.
          </p>
        </div>
        {events && form === null && (
          <button onClick={() => setForm('new')} className={primaryBtn}>
            <Plus className="w-4 h-4" /> New awards
          </button>
        )}
      </header>

      {form === 'new' && <EventForm onSaved={saved} onCancel={() => setForm(null)} />}

      {error ? (
        <div className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-4">{error}</div>
      ) : !events ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-7 h-7 text-[#6D28D9]/60 animate-spin" />
        </div>
      ) : events.length === 0 && form === null ? (
        <div className={`${card} p-14 text-center`}>
          <Trophy className="w-9 h-9 text-[#1A1815]/20 mx-auto mb-3" />
          <p className="text-sm text-[#1A1815]/60">
            No awards yet. Create one to let clubs start nominating projects.
          </p>
        </div>
      ) : (
        events.map((e) =>
          form !== null && form !== 'new' && form.id === e.id ? (
            <EventForm key={e.id} event={e} onSaved={saved} onCancel={() => setForm(null)} />
          ) : (
            <EventCard key={e.id} event={e} onEdit={() => setForm(e)} reload={load} />
          ),
        )
      )}
    </div>
  )
}

function EventForm({
  event,
  onSaved,
  onCancel,
}: {
  event?: AdminAwardEvent
  onSaved: () => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(event?.title ?? 'Half-Yearly Awards')
  const [description, setDescription] = useState(event?.description ?? '')
  const [opensOn, setOpensOn] = useState(event?.opens_on ?? todayIST())
  const [closesOn, setClosesOn] = useState(event?.closes_on ?? '')
  const [halfStart, setHalfStart] = useState(event?.half_start ?? halfStartOf(todayIST()))
  const [categories, setCategories] = useState<CategoryDraft[]>([
    { name: '', avenue: '' },
    { name: '', avenue: '' },
  ])
  const setCategory = (i: number, patch: Partial<CategoryDraft>) =>
    setCategories((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const hasNominations = event?.categories.some((c) => c.nominations.length > 0) ?? false
  const [saving, setSaving] = useState(false)

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setSaving(true)
    const ok = await send(
      event ? `/api/admin/awards/${event.id}` : '/api/admin/awards',
      event ? 'PATCH' : 'POST',
      {
        title,
        description,
        opens_on: opensOn,
        closes_on: closesOn,
        half_start: halfStart,
        ...(event ? {} : { categories: categories.map((c) => ({ name: c.name, avenue: c.avenue || null })) }),
      },
    )
    setSaving(false)
    if (!ok) return
    toast.success(event ? 'Awards updated' : 'Awards created')
    onSaved()
  }

  return (
    <form onSubmit={submit} className={`${card} p-6 space-y-4`}>
      <h2 className="font-bold text-lg">{event ? 'Edit awards' : 'New awards'}</h2>
      <div>
        <label htmlFor="aw-title" className={lbl}>Title</label>
        <input id="aw-title" required value={title} onChange={(e) => setTitle(e.target.value)} className={inp} />
      </div>
      <div>
        <label htmlFor="aw-half" className={lbl}>Projects from</label>
        <select
          id="aw-half"
          value={halfStart}
          disabled={hasNominations}
          onChange={(e) => setHalfStart(e.target.value)}
          className={`${inp} disabled:opacity-60`}
        >
          {[...new Set([...halfOptions(), halfStart])].map((h) => (
            <option key={h} value={h}>{halfLabel(h)}</option>
          ))}
        </select>
        <p className="text-xs text-[#1A1815]/60 mt-1.5">
          {hasNominations
            ? 'Clubs have already nominated, so this can’t be changed.'
            : 'Clubs can only nominate projects reported for these months.'}
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="aw-opens" className={lbl}>Nominations open on</label>
          <input id="aw-opens" type="date" required value={opensOn} onChange={(e) => setOpensOn(e.target.value)} className={inp} />
        </div>
        <div>
          <label htmlFor="aw-closes" className={lbl}>Last day to nominate</label>
          <input id="aw-closes" type="date" required min={opensOn} value={closesOn} onChange={(e) => setClosesOn(e.target.value)} className={inp} />
        </div>
      </div>
      <div>
        <label htmlFor="aw-desc" className={lbl}>Note to clubs (optional)</label>
        <textarea id="aw-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inp} />
      </div>
      {!event && (
        <fieldset>
          <legend className={lbl}>Categories</legend>
          <p className="text-xs text-[#1A1815]/60 mb-2">
            Pick an avenue to list only that avenue&apos;s projects in the category.
          </p>
          <div className="space-y-2">
            {categories.map((c, i) => (
              <div key={i} className="flex flex-col sm:flex-row gap-2">
                <input
                  required={i === 0}
                  aria-label={`Category ${i + 1} name`}
                  placeholder={i === 0 ? 'Best Community Service Project' : 'Category name'}
                  value={c.name}
                  onChange={(e) => setCategory(i, { name: e.target.value })}
                  className={inp}
                />
                <div className="flex gap-2">
                  <AvenueSelect
                    label={`Category ${i + 1} avenue`}
                    value={c.avenue}
                    onChange={(avenue) => setCategory(i, { avenue })}
                  />
                  {categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCategories((list) => list.filter((_, j) => j !== i))}
                      aria-label={`Remove category ${i + 1}`}
                      className={`${iconBtn} self-center shrink-0`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCategories((list) => [...list, { name: '', avenue: '' }])}
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] hover:underline"
          >
            <Plus className="w-4 h-4" /> Add another category
          </button>
        </fieldset>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={saving} className={primaryBtn}>
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {event ? 'Save changes' : 'Create awards'}
        </button>
        <button type="button" onClick={onCancel} className="text-sm font-medium text-[#1A1815]/65 hover:text-[#1A1815] px-3">
          Cancel
        </button>
      </div>
    </form>
  )
}

function EventCard({
  event,
  onEdit,
  reload,
}: {
  event: AdminAwardEvent
  onEdit: () => void
  reload: () => Promise<void>
}) {
  const [newCategory, setNewCategory] = useState<CategoryDraft>({ name: '', avenue: '' })
  const [renaming, setRenaming] = useState<({ id: string } & CategoryDraft) | null>(null)
  const [busy, setBusy] = useState(false)
  const total = event.categories.reduce((n, c) => n + c.nominations.length, 0)

  const act = async (url: string, method: string, body?: unknown) => {
    setBusy(true)
    const ok = await send(url, method, body)
    if (ok) await reload()
    setBusy(false)
    return ok
  }

  const nominationsWarning = (n: number) =>
    n ? ` This also deletes ${n} nomination${n === 1 ? '' : 's'}.` : ''

  return (
    <section className={`${card} overflow-hidden`}>
      <header className="p-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-bold text-lg leading-tight">{event.title}</h2>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STATUS[event.status].chip}`}>
              {STATUS[event.status].label}
            </span>
          </div>
          <p className="text-sm text-[#1A1815]/65 mt-1">
            Projects from {halfLabel(event.half_start)} · nominations {formatAwardDate(event.opens_on)} –{' '}
            {formatAwardDate(event.closes_on)}
          </p>
          <p className="text-sm text-[#1A1815]/65">
            {total} nomination{total === 1 ? '' : 's'} from {event.clubCount} club{event.clubCount === 1 ? '' : 's'}
          </p>
          {event.description && (
            <p className="text-sm text-[#1A1815]/60 mt-2 whitespace-pre-line">{event.description}</p>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={onEdit} aria-label="Edit awards" title="Edit" className={iconBtn}>
            <Pencil className="w-4 h-4" />
          </button>
          <button
            disabled={busy}
            onClick={() => {
              if (confirm(`Delete "${event.title}" and its categories?${nominationsWarning(total)} This can't be undone.`))
                act(`/api/admin/awards/${event.id}`, 'DELETE')
            }}
            aria-label="Delete awards"
            title="Delete"
            className={`${iconBtn} hover:text-red-600 hover:bg-red-50`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {event.categories.map((c) => (
        <div key={c.id} className="border-t border-[#1A1815]/8 px-6 py-4">
          {renaming?.id === c.id ? (
            <form
              className="flex flex-col sm:flex-row gap-2"
              onSubmit={async (ev) => {
                ev.preventDefault()
                if (
                  await act(`/api/admin/awards/categories/${c.id}`, 'PATCH', {
                    name: renaming.name,
                    avenue: renaming.avenue || null,
                  })
                )
                  setRenaming(null)
              }}
            >
              <input
                autoFocus
                required
                aria-label="Category name"
                value={renaming.name}
                onChange={(ev) => setRenaming({ ...renaming, name: ev.target.value })}
                className={inp}
              />
              <AvenueSelect
                label="Category avenue"
                value={renaming.avenue}
                onChange={(avenue) => setRenaming({ ...renaming, avenue })}
              />
              <div className="flex gap-2 shrink-0">
                <button type="submit" disabled={busy} className={primaryBtn}>Save</button>
                <button type="button" onClick={() => setRenaming(null)} className="text-sm text-[#1A1815]/65 px-2">
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h3 className="font-semibold flex-1 min-w-0">
                {c.name}{' '}
                {c.avenue && (
                  <span className="align-middle text-xs font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2 py-0.5 rounded-full mr-1">
                    Only {c.avenue}
                  </span>
                )}
                <span className="font-normal text-sm text-[#1A1815]/55">
                  ({c.nominations.length} nominated)
                </span>
              </h3>
              <button
                onClick={() => setRenaming({ id: c.id, name: c.name, avenue: c.avenue ?? '' })}
                aria-label={`Edit ${c.name}`}
                title="Edit"
                className={iconBtn}
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm(`Delete the category "${c.name}"?${nominationsWarning(c.nominations.length)}`))
                    act(`/api/admin/awards/categories/${c.id}`, 'DELETE')
                }}
                aria-label={`Delete ${c.name}`}
                title="Delete"
                className={`${iconBtn} hover:text-red-600 hover:bg-red-50`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {c.nominations.length > 0 && (
            <ul className="mt-3 space-y-2">
              {c.nominations.map((n) => (
                <NominationCard key={n.id} n={n} />
              ))}
            </ul>
          )}
        </div>
      ))}

      <form
        className="border-t border-[#1A1815]/8 px-6 py-4 flex flex-col sm:flex-row gap-2"
        onSubmit={async (ev) => {
          ev.preventDefault()
          if (
            await act(`/api/admin/awards/${event.id}`, 'POST', {
              name: newCategory.name,
              avenue: newCategory.avenue || null,
            })
          )
            setNewCategory({ name: '', avenue: '' })
        }}
      >
        <input
          required
          aria-label="New category name"
          placeholder="New category name"
          value={newCategory.name}
          onChange={(ev) => setNewCategory({ ...newCategory, name: ev.target.value })}
          className={inp}
        />
        <AvenueSelect
          label="New category avenue"
          value={newCategory.avenue}
          onChange={(avenue) => setNewCategory({ ...newCategory, avenue })}
        />
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] border border-[#6D28D9]/30 hover:bg-[#F5F3FF] disabled:opacity-50 rounded-xl px-4"
        >
          <Plus className="w-4 h-4" /> Add category
        </button>
      </form>
    </section>
  )
}

/** One nominated project: a summary row that opens to the full report. */
function NominationCard({ n }: { n: AdminNomination }) {
  const p = n.project
  // Links come from club input — only open real web addresses.
  const web = (u?: string | null) => (u && /^https?:\/\//i.test(u) ? u : null)
  const photos = web(p.drive_folder_url)
  const social = web(p.social_media_url)
  const dates = [p.project_date, p.end_date && p.end_date !== p.project_date ? p.end_date : null]
    .filter((d): d is string => !!d)
    .map(formatAwardDate)
    .join(' – ')
  const facts: [string, string | number | null | undefined][] = [
    ['Club', n.club_name],
    ['Avenue', p.avenue],
    ['Date', dates || null],
    ['Reported for', p.report_month ? periodLabel(p.report_month) : null],
    ['Venue', p.venue],
    ['Group', p.group_no],
    ['Beneficiaries', p.beneficiaries],
    ['Volunteers', p.volunteers],
    ['Man-hours', p.man_hours],
    ['Chairperson', p.chairperson_name],
    ['Project secretary', p.secretary_name],
    ['Joint project with', p.is_joint_project ? p.joint_partner || 'Yes' : null],
    ['Areas of focus', p.areas_of_focus?.length ? p.areas_of_focus.join(', ') : null],
    ['Nominated by', n.nominated_by_name],
  ]

  return (
    <li className="rounded-xl bg-[#FAFAF9] border border-[#1A1815]/6 text-sm">
      <details className="group">
        <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <p className="font-medium">
              {p.project_name}{' '}
              <span
                className={`align-middle text-xs font-semibold px-2 py-0.5 rounded-full ${
                  n.preference === 1 ? 'bg-[#F2A410]/15 text-[#9B6A00]' : 'bg-[#1A1815]/6 text-[#1A1815]/65'
                }`}
              >
                {n.preference === 1 ? '1st' : '2nd'}
              </span>
            </p>
            <p className="text-[#1A1815]/60 mt-0.5 truncate">
              {[n.club_name, p.avenue, p.project_date && formatAwardDate(p.project_date)].filter(Boolean).join(' · ')}
            </p>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            <span className="group-open:hidden">Details</span>
            <span className="hidden group-open:inline">Hide</span>
            <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
          </span>
        </summary>

        <div className="border-t border-[#1A1815]/8 px-4 py-4 space-y-4">
          {p.description && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[#1A1815]/55">Description</h4>
              <p className="mt-1 whitespace-pre-line leading-relaxed">{p.description}</p>
            </div>
          )}
          {p.outcome && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[#1A1815]/55">Outcome</h4>
              <p className="mt-1 whitespace-pre-line leading-relaxed">{p.outcome}</p>
            </div>
          )}
          {!p.description && !p.outcome && (
            <p className="text-[#1A1815]/55">The club didn&apos;t add a description or outcome.</p>
          )}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            {facts
              .filter(([, v]) => v !== null && v !== undefined && v !== '')
              .map(([label, v]) => (
                <div key={label} className="flex gap-2">
                  <dt className="text-[#1A1815]/55 shrink-0 w-32">{label}</dt>
                  <dd className="font-medium min-w-0 break-words">{v}</dd>
                </div>
              ))}
          </dl>
          {(photos || social) && (
            <div className="flex flex-wrap gap-2">
              {photos && (
                <a
                  href={photos}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A468F] border border-[#1A468F]/25 hover:bg-[#1A468F]/5 rounded-lg px-3 py-2"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Photos folder
                </a>
              )}
              {social && (
                <a
                  href={social}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A468F] border border-[#1A468F]/25 hover:bg-[#1A468F]/5 rounded-lg px-3 py-2"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Social media post
                </a>
              )}
            </div>
          )}
        </div>
      </details>
    </li>
  )
}
