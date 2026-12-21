'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Trophy } from 'lucide-react'
import { formatAwardDate, type ClubAwardEvent } from '@/lib/awards'

/** Half-Yearly Awards entry point on the President and Secretary homes. */
export default function AwardsCard() {
  const [events, setEvents] = useState<ClubAwardEvent[] | null>(null)

  useEffect(() => {
    fetch('/api/awards')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setEvents(d?.events ?? null))
      .catch(() => {})
  }, [])

  if (!events) return null

  const open = events.filter((e) => e.status === 'open')
  const upcoming = events.filter((e) => e.status === 'upcoming').at(-1)
  const categories = open.flatMap((e) => e.categories)
  const done = categories.filter((c) => c.nominations.length > 0).length
  // Events arrive latest-closing first, so the last open one closes soonest.
  const next = open.at(-1)

  const text = next
    ? `${done} of ${categories.length} categories nominated · closes ${formatAwardDate(next.closes_on)}`
    : upcoming
      ? `Nominations open on ${formatAwardDate(upcoming.opens_on)}`
      : 'No nominations open right now'

  return (
    <Link
      href="/awards"
      className="group flex items-center gap-4 rounded-2xl border border-[#F2A410]/25 bg-[#F2A410]/[0.05] hover:border-[#F2A410]/50 p-6 transition-colors"
    >
      <div className="w-12 h-12 rounded-2xl bg-[#F2A410]/15 flex items-center justify-center ring-1 ring-[#F2A410]/30 shrink-0">
        <Trophy className="w-5 h-5 text-[#F2A410]" />
      </div>
      <div className="flex-1 min-w-0">
        <h2 className="font-bold text-lg leading-tight">Half-Yearly Awards</h2>
        <p className="text-sm text-white/50 mt-1">{text}</p>
      </div>
      {next && (
        <span className="hidden sm:inline text-sm font-semibold text-[#F2A410] shrink-0">
          Nominate projects
        </span>
      )}
      <ChevronRight className="w-5 h-5 text-white/30 group-hover:text-[#F2A410] transition-colors shrink-0" />
    </Link>
  )
}
