'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import {
  BadgeCheck,
  BookMarked,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Crown,
  Loader2,
  LogOut,
  QrCode,
  Trash2,
  Trophy,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import DrcBookings, { type DRCEvent, type DrcData } from '@/components/DrcBookings'
import { activeReportMonth, deadlineState, periodLabel } from '@/lib/projects'
import { formatAwardDate, type ClubAwardEvent } from '@/lib/awards'

/* ────────────────────────────────────────────────────────────────
 * Club officer home — shared by the President (/portal) and Secretary
 * (/secretary) portals. Leads with what needs doing (approvals, the
 * month's report, open awards, unbooked DRC meetings), then one-tap
 * shortcuts. The identity pass opens in a dialog.
 * ────────────────────────────────────────────────────────────── */

type Profile = {
  id: string
  full_name: string
  email: string
  club_name: string
  phone_number: string
  designation: string
}

type MembershipRequest = {
  id: string
  full_name: string
  email: string
  phone_number: string
  ri_id: string | null
  created_at: string
}

type Tone = 'urgent' | 'warn' | 'info'
type Todo = { key: string; tone: Tone; icon: LucideIcon; title: string; detail: string; action: string; href: string }

const TONE: Record<Tone, string> = {
  urgent: 'bg-red-500/15 text-red-300 ring-red-500/30',
  warn: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  info: 'bg-[#6D28D9]/20 text-[#C4B5FD] ring-[#6D28D9]/30',
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export type OfficerRole = 'president' | 'secretary'
const HOME: Record<OfficerRole, string> = { president: '/portal', secretary: '/secretary' }

export default function ClubHome({ role }: { role: OfficerRole }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [drc, setDrc] = useState<DrcData | null>(null)
  const [drcEvents, setDrcEvents] = useState<DRCEvent[]>([])
  const [pulse, setPulse] = useState<{ memberCount: number; projectCount: number } | null>(null)
  const [reportError, setReportError] = useState<string | null>(null)
  const [awards, setAwards] = useState<ClubAwardEvent[]>([])
  const [requests, setRequests] = useState<MembershipRequest[]>([])
  const [actingOn, setActingOn] = useState<string | null>(null)
  const [passOpen, setPassOpen] = useState(false)
  const [now] = useState(() => Date.now())

  const loadRequests = () =>
    fetch('/api/registrations?status=pending')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRequests(d?.registrations ?? []))
      .catch(() => {})

  const actOnRequest = async (req: MembershipRequest, action: 'approve' | 'reject') => {
    if (action === 'reject' && !confirm(`Decline ${req.full_name}'s registration?`)) return
    setActingOn(req.id)
    try {
      const res = await fetch(`/api/registrations/${req.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Action failed')
      toast.success(action === 'approve' ? `${req.full_name} is now a member 🎉` : 'Registration declined')
      loadRequests()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setActingOn(null)
    }
  }

  useEffect(() => {
    async function load() {
      const res = await fetch('/api/drc')
      if (!res.ok) {
        window.location.href = '/'
        return
      }
      const data = await res.json()
      // Each officer has their own home.
      const actual = data.profile?.role as OfficerRole | undefined
      if (actual && actual !== role) {
        window.location.href = HOME[actual]
        return
      }
      setProfile(data.profile)
      setDrc({ profile: data.profile, events: data.events ?? [], chiefContact: data.chiefContact ?? null })
      setDrcEvents(data.events ?? [])

      // The rest loads in the background; each part simply stays hidden on failure.
      fetch('/api/secretary/projects')
        .then(async (r) => {
          const d = await r.json().catch(() => null)
          // e.g. an account not yet linked to a club
          if (!r.ok) setReportError(d?.error ?? null)
          return r.ok ? d : null
        })
        .then((d) => {
          if (!d?.profile) return
          const month = d.activeMonth ?? activeReportMonth()
          const count = (d.projects ?? []).filter((p: { report_month: string }) => p.report_month === month).length
          setPulse({ memberCount: d.memberCount ?? 0, projectCount: count })
        })
        .catch(() => {})
      fetch('/api/awards')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setAwards(d?.events ?? []))
        .catch(() => {})
      loadRequests()
    }
    load()
  }, [role])

  async function handleSignOut() {
    await fetch('/api/auth', { method: 'DELETE' })
    window.location.href = '/'
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#6D28D9] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  /* ── What needs doing ─────────────────────────────────────────── */
  const month = activeReportMonth()
  const dl = deadlineState(month)
  const openAwards = awards.filter((e) => e.status === 'open')
  const awardCats = openAwards.flatMap((e) => e.categories)
  const awardsLeft = awardCats.filter((c) => c.nominations.length === 0).length
  const nextAwardClose = openAwards.at(-1)?.closes_on // latest-closing first, so last closes soonest
  const unbooked = drcEvents.filter(
    (e) => !e.booked && !e.booking_closed && new Date(e.start_time).getTime() > now,
  )

  const todos: Todo[] = []
  if (requests.length > 0)
    todos.push({
      key: 'requests',
      tone: 'urgent',
      icon: UserPlus,
      title: `${plural(requests.length, 'membership request')} waiting`,
      detail: 'Approve or decline new members',
      action: 'Review',
      href: '#requests',
    })
  if (pulse && pulse.projectCount === 0)
    todos.push({
      key: 'report',
      tone: dl.status === 'overdue' ? 'urgent' : dl.status === 'due-soon' ? 'warn' : 'info',
      icon: ClipboardList,
      title: `${periodLabel(month)} report not submitted`,
      detail:
        dl.status === 'overdue'
          ? `${plural(dl.days, 'day')} overdue`
          : `Due ${dl.deadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${plural(dl.days, 'day')} left`,
      action: 'Add projects',
      href: '/secretary/projects',
    })
  if (awardsLeft > 0 && nextAwardClose)
    todos.push({
      key: 'awards',
      tone: 'warn',
      icon: Trophy,
      title: `Nominate for ${awardsLeft === 1 ? '1 award category' : `${awardsLeft} award categories`}`,
      detail: `${awardCats.length - awardsLeft} of ${awardCats.length} done · closes ${formatAwardDate(nextAwardClose)}`,
      action: 'Nominate',
      href: '/awards',
    })
  if (unbooked.length > 0)
    todos.push({
      key: 'drc',
      tone: 'info',
      icon: BookMarked,
      title: `${plural(unbooked.length, 'DRC meeting')} not booked`,
      detail: `Next: ${unbooked[0].name}`,
      action: 'Book',
      href: '#drc',
    })

  const shortcuts: { label: string; detail: string; icon: LucideIcon; href?: string; onClick?: () => void }[] = [
    {
      label: 'Monthly reports',
      detail: pulse ? `${plural(pulse.projectCount, 'project')} this month` : 'Upload projects',
      icon: ClipboardList,
      href: '/secretary/projects',
    },
    {
      label: 'Awards',
      detail: nextAwardClose ? `Open until ${formatAwardDate(nextAwardClose)}` : 'Half-yearly nominations',
      icon: Trophy,
      href: '/awards',
    },
    // Only presidents can add members; secretaries get DRC booking instead.
    role === 'president'
      ? {
          label: 'Add member',
          detail: pulse ? `${plural(pulse.memberCount, 'member')} now` : 'Recruit to your club',
          icon: UserPlus,
          href: '/dashboard/add-member',
        }
      : {
          label: 'Book DRC',
          detail: unbooked.length ? `${plural(unbooked.length, 'meeting')} to book` : 'District council meetings',
          icon: BookMarked,
          href: '#drc',
        },
    { label: 'My pass', detail: 'QR for event check-in', icon: QrCode, onClick: () => setPassOpen(true) },
  ]

  const tile =
    'group flex flex-col gap-3 rounded-2xl border border-white/8 bg-white/[0.03] hover:border-[#6D28D9]/45 hover:bg-[#6D28D9]/[0.07] p-4 text-left transition-colors'

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* ── Nav ── */}
      <nav className="sticky top-0 z-50 w-full px-4 sm:px-6 py-3 flex items-center justify-between gap-3 border-b border-white/5 bg-black/60 backdrop-blur-md">
        <Image src="/vibe-logo.jpg" alt="VIBE" width={2480} height={610} className="h-8 w-auto" />
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPassOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-full px-3 py-2 transition-colors"
          >
            <QrCode className="w-3.5 h-3.5" /> My pass
          </button>
          <button
            onClick={handleSignOut}
            aria-label="Sign out"
            className="inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white border border-white/10 hover:border-white/30 rounded-full px-3 py-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* ── Greeting ── */}
        <header>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD]">
            {role === 'president' ? <Crown className="w-3.5 h-3.5" /> : <BadgeCheck className="w-3.5 h-3.5" />}
            {role === 'president' ? 'President' : 'Club Secretary'} · {profile.club_name ?? 'No club linked'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Hi, {profile.full_name?.split(' ')[0]} 👋
          </h1>
        </header>

        {reportError && (
          <p className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 text-sm text-amber-100/90">
            {reportError}
          </p>
        )}

        {/* ── Needs your attention ── */}
        <section aria-labelledby="todo-h">
          <h2 id="todo-h" className="text-sm font-semibold text-white/70 mb-3">
            {todos.length ? 'Needs your attention' : 'Your club'}
          </h2>
          {todos.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
              <p className="text-sm text-emerald-100/90">You&apos;re all caught up. Nothing needs action right now.</p>
            </div>
          ) : (
            <ul className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/8 overflow-hidden">
              {todos.map((t) => (
                <li key={t.key}>
                  <a href={t.href} className="flex items-center gap-3 p-4 hover:bg-white/[0.04] transition-colors">
                    <span className={`w-10 h-10 rounded-xl flex items-center justify-center ring-1 shrink-0 ${TONE[t.tone]}`}>
                      <t.icon className="w-[18px] h-[18px]" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-[15px] leading-snug">{t.title}</span>
                      <span className="block text-sm text-white/55 mt-0.5 truncate">{t.detail}</span>
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-1 text-sm font-semibold text-[#C4B5FD]">
                      <span className="hidden sm:inline">{t.action}</span>
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ── Shortcuts ── */}
        <section aria-label="Shortcuts" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {shortcuts.map((s) => {
            const body = (
              <>
                <span className="w-10 h-10 rounded-xl bg-[#6D28D9]/20 ring-1 ring-[#6D28D9]/30 flex items-center justify-center">
                  <s.icon className="w-[18px] h-[18px] text-[#C4B5FD]" />
                </span>
                <span>
                  <span className="block font-semibold text-sm">{s.label}</span>
                  <span className="block text-xs text-white/50 mt-0.5">{s.detail}</span>
                </span>
              </>
            )
            return s.href ? (
              <Link key={s.label} href={s.href} className={tile}>
                {body}
              </Link>
            ) : (
              <button key={s.label} type="button" onClick={s.onClick} className={tile}>
                {body}
              </button>
            )
          })}
        </section>

        {/* ── Membership requests ── */}
        {requests.length > 0 && (
          <section id="requests" aria-labelledby="req-h" className="scroll-mt-20">
            <h2 id="req-h" className="text-lg font-bold mb-3">
              Membership requests{' '}
              <span className="align-middle text-xs font-bold bg-[#F2A410]/20 text-[#F2A410] px-2 py-0.5 rounded-full">
                {requests.length}
              </span>
            </h2>
            <div className="space-y-3">
              {requests.map((req) => (
                <div key={req.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold">{req.full_name}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs text-white/55">
                        <span className="break-all">{req.email}</span>
                        <span>{req.phone_number}</span>
                        {req.ri_id && <span>RI {req.ri_id}</span>}
                        <span>
                          Applied {new Date(req.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => actOnRequest(req, 'approve')}
                        disabled={actingOn === req.id}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-semibold rounded-xl px-4 py-2.5 transition-colors"
                      >
                        {actingOn === req.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        Approve
                      </button>
                      <button
                        onClick={() => actOnRequest(req, 'reject')}
                        disabled={actingOn === req.id}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 text-white/70 hover:text-red-300 border border-white/15 hover:border-red-400/40 hover:bg-red-500/10 text-sm rounded-xl px-4 py-2.5 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        Decline
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── DRC booking ── */}
        <div id="drc" className="scroll-mt-20">
          {drc && <DrcBookings initial={drc} onEventsChange={setDrcEvents} />}
        </div>
      </main>

      {/* ── Identity pass ── */}
      <Dialog open={passOpen} onOpenChange={setPassOpen}>
        <DialogContent className="bg-[#0f0f13] border-white/10 text-white sm:max-w-[360px]">
          <DialogHeader>
            <DialogTitle className="text-lg">Your identity pass</DialogTitle>
            <DialogDescription className="text-white/55">
              Show this at event check-in to log your attendance and earn points.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 py-2">
            {profile.email ? (
              <div className="bg-white p-4 rounded-2xl">
                <QRCodeSVG value={`vibe:email:${profile.email}`} size={220} level="Q" includeMargin={false} />
              </div>
            ) : (
              <p className="text-sm text-red-300">Your email is missing. Contact the district admin.</p>
            )}
            <p className="font-semibold">{profile.full_name}</p>
            <p className="text-xs text-white/50 break-all -mt-2">{profile.email}</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
