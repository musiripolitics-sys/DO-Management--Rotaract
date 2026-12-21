'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Trophy } from 'lucide-react'
import { toast } from 'sonner'
import { periodLabel } from '@/lib/projects'
import {
  formatAwardDate,
  halfLabel,
  inHalf,
  avenueMatches,
  type AwardProjectOption,
  type AwardStatus,
  type ClubAwardCategory,
  type Preference,
  PREFERENCES,
  preferenceLabel,
  type ClubAwardEvent,
} from '@/lib/awards'

/* ────────────────────────────────────────────────────────────────
 * Half-Yearly Awards — a club's President or Secretary picks one
 * reported project per category. Each pick saves as it is selected.
 * ────────────────────────────────────────────────────────────── */

type Data = {
  profile: { club_name: string | null; role: 'president' | 'secretary' }
  events: ClubAwardEvent[]
  projects: AwardProjectOption[]
}

/** The club's projects that fit the half-year (and the category's avenue), by month. */
function eligibleByMonth(projects: AwardProjectOption[], halfStart: string, avenue: string | null = null) {
  const months = new Map<string, AwardProjectOption[]>()
  for (const p of projects) {
    if (!inHalf(p.report_month, halfStart) || !avenueMatches(p.avenue, avenue)) continue
    months.set(p.report_month, [...(months.get(p.report_month) ?? []), p])
  }
  return [...months]
}

const STATUS: Record<AwardStatus, { label: string; chip: string }> = {
  open: { label: 'Open', chip: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  upcoming: { label: 'Coming soon', chip: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  closed: { label: 'Closed', chip: 'bg-white/8 text-white/55 border-white/15' },
}

function windowText(e: ClubAwardEvent) {
  if (e.status === 'upcoming')
    return `Nominations run ${formatAwardDate(e.opens_on)} – ${formatAwardDate(e.closes_on)}`
  return e.status === 'open'
    ? `Nominate until the end of ${formatAwardDate(e.closes_on)}`
    : `Nominations closed on ${formatAwardDate(e.closes_on)}`
}

export default function AwardsPage() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<string | null>(null)

  const load = async () => {
    try {
      const res = await fetch('/api/awards')
      if (res.status === 401) {
        window.location.href = '/'
        return
      }
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Could not load awards')
      setData(d)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load awards')
    }
  }
  useEffect(() => {
    load()
  }, [])

  const nominate = async (category: ClubAwardCategory, preference: Preference, projectId: string | null) => {
    setSaving(`${category.id}:${preference}`)
    try {
      const res = await fetch('/api/awards', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category_id: category.id, preference, project_id: projectId }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Could not save nomination')
      toast.success(
        projectId ? `${preferenceLabel(preference)} saved for ${category.name}` : 'Nomination removed',
      )
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save nomination')
    }
    await load()
    setSaving(null)
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
        {error ? (
          <>
            <AlertTriangle className="w-10 h-10 text-amber-400/80" />
            <p className="text-white/70 max-w-sm text-sm">{error}</p>
            <Link href="/" className="text-sm font-semibold text-[#A78BFA] hover:text-white">
              Go home
            </Link>
          </>
        ) : (
          <Loader2 className="w-8 h-8 text-[#6D28D9] animate-spin" />
        )}
      </div>
    )
  }

  const { profile, events, projects } = data

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <nav className="sticky top-0 z-40 w-full px-6 py-4 flex items-center justify-between border-b border-white/5 bg-black/40 backdrop-blur-md">
        <Image src="/vibe-logo.jpg" alt="VIBE" width={2480} height={610} className="h-8 w-auto" />
        <Link
          href={profile.role === 'president' ? '/portal' : '/secretary'}
          className="inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white border border-white/10 hover:border-white/30 rounded-full px-3 py-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Portal
        </Link>
      </nav>

      <main className="max-w-3xl mx-auto px-5 sm:px-6 py-10 space-y-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Half-Yearly Awards</h1>
          <p className="text-white/50 mt-2 text-sm">
            Choose a 1st and 2nd preference {profile.club_name ?? 'club'} project for each category. You can change a choice until
            nominations close.
          </p>
        </div>

        {events.length === 0 && (
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-12 text-center">
            <Trophy className="w-10 h-10 text-white/15 mx-auto mb-3" />
            <p className="text-white/50 text-sm">No awards have been announced yet.</p>
          </div>
        )}

        {events.map((e) => {
          const months = eligibleByMonth(projects, e.half_start)
          return (
            <section key={e.id} className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden">
              <header className="p-6 border-b border-white/8">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-xl font-bold leading-tight">{e.title}</h2>
                  <span className={`shrink-0 text-xs font-semibold border px-2.5 py-1 rounded-full ${STATUS[e.status].chip}`}>
                    {STATUS[e.status].label}
                  </span>
                </div>
                <p className="text-sm text-white/60 mt-1.5">
                  For projects from {halfLabel(e.half_start)} · {windowText(e)}
                </p>
                {e.description && <p className="text-sm text-white/50 mt-3 whitespace-pre-line">{e.description}</p>}
                {e.status === 'open' && months.length === 0 && (
                  <p className="text-sm text-amber-200 mt-3">
                    Your club has no reported projects from {halfLabel(e.half_start)} yet.{' '}
                    <Link href="/secretary/projects" className="font-semibold underline">
                      Add a project
                    </Link>
                  </p>
                )}
              </header>

              <ul className="divide-y divide-white/8">
                {e.categories.map((c) => {
                  const options = c.avenue ? eligibleByMonth(projects, e.half_start, c.avenue) : months
                  return (
                  <li key={c.id} className="p-6 space-y-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{c.name}</h3>
                      {c.avenue && <p className="text-xs text-white/55 mt-1">Only {c.avenue} projects</p>}
                      {e.status === 'open' && c.avenue && options.length === 0 && c.nominations.length === 0 && (
                        <p className="text-xs text-amber-200 mt-1">
                          No {c.avenue} projects from {halfLabel(e.half_start)}. Set the avenue on a project to list it here.
                        </p>
                      )}
                    </div>
                    {PREFERENCES.map((pref) => {
                      const pick = c.nominations.find((n) => n.preference === pref)
                      const otherId = c.nominations.find((n) => n.preference !== pref)?.project_id
                      const id = `${c.id}-${pref}`
                      const waiting = pref === 2 && !c.nominations.some((n) => n.preference === 1)
                      return (
                        <div key={pref} className="grid sm:grid-cols-[10rem_1fr] gap-x-4 gap-y-1.5 sm:items-center">
                          <label htmlFor={id} className="text-sm text-white/70">
                            {preferenceLabel(pref)}
                          </label>
                          {e.status === 'open' ? (
                            <div className="relative">
                              <select
                                id={id}
                                value={pick?.project_id ?? ''}
                                disabled={saving !== null || waiting || (options.length === 0 && !pick)}
                                onChange={(ev) => nominate(c, pref, ev.target.value || null)}
                                className="w-full bg-[#15151b] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/60 disabled:opacity-50"
                              >
                                <option value="">
                                  {pick ? 'Remove nomination' : waiting ? 'Choose the 1st preference first' : 'Select a project'}
                                </option>
                                {/* Keep showing a pick whose report was later moved to another month. */}
                                {pick && !options.some(([, list]) => list.some((p) => p.id === pick.project_id)) && (
                                  <option value={pick.project_id}>{pick.project_name}</option>
                                )}
                                {options.map(([month, list]) => (
                                  <optgroup key={month} label={periodLabel(month)}>
                                    {list
                                      .filter((p) => p.id !== otherId)
                                      .map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.project_name}
                                        </option>
                                      ))}
                                  </optgroup>
                                ))}
                              </select>
                              {saving === `${c.id}:${pref}` && (
                                <Loader2 className="absolute right-8 top-3 w-4 h-4 text-white/60 animate-spin" />
                              )}
                            </div>
                          ) : (
                            <p className="text-sm text-white/60">
                              {pick?.project_name ?? (e.status === 'closed' ? 'Not nominated' : 'Not open yet')}
                            </p>
                          )}
                          {pick?.nominated_by_name && (
                            <p className="sm:col-start-2 text-xs text-emerald-300/90 flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Nominated by {pick.nominated_by_name}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </main>
    </div>
  )
}
