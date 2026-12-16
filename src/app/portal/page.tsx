'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  CheckCircle2,
  UserPlus,
  ChevronRight,
  LogOut,
  Crown,
  Trash2,
  TriangleAlert,
  Loader2,
  ClipboardList,
  TrendingUp,
} from 'lucide-react'
import DrcBookings, { type DrcData } from '@/components/DrcBookings'
import AwardsCard from '@/components/AwardsCard'
import { toast } from 'sonner'
import Image from 'next/image'
import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'
import { activeReportMonth, deadlineState, periodLabel } from '@/lib/projects'

type Profile = {
  id: string
  full_name: string
  email: string
  club_name: string
  phone_number: string
  designation: string
}

export default function PresidentPortal() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [drc, setDrc] = useState<DrcData | null>(null)
  const [loading, setLoading] = useState(true)
  // Club pulse — members + this period's report status (president = secondary reporter)
  const [pulse, setPulse] = useState<{ memberCount: number; projectCount: number } | null>(null)

  // Membership requests awaiting this president's approval
  type MembershipRequest = {
    id: string
    full_name: string
    email: string
    phone_number: string
    ri_id: string | null
    created_at: string
  }
  const [requests, setRequests] = useState<MembershipRequest[]>([])
  const [actingOn, setActingOn] = useState<string | null>(null)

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
      // Secretaries share the DRC API but have their own home.
      if (data.profile?.role === 'secretary') {
        window.location.href = '/secretary'
        return
      }
      setProfile(data.profile)
      setDrc({ profile: data.profile, events: data.events ?? [], chiefContact: data.chiefContact ?? null })
      setLoading(false)

      // Non-blocking: club pulse (reports API also serves presidents)
      fetch('/api/secretary/projects')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d?.profile) return
          const month = d.activeMonth ?? activeReportMonth()
          const count = (d.projects ?? []).filter(
            (p: { report_month: string }) => p.report_month === month,
          ).length
          setPulse({ memberCount: d.memberCount ?? 0, projectCount: count })
        })
        .catch(() => {})

      // Non-blocking: pending membership requests for this club
      loadRequests()
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSignOut() {
    // Cookie is HttpOnly now — must be cleared server-side
    await fetch('/api/auth', { method: 'DELETE' })
    window.location.href = '/'
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#6D28D9] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* ── Nav ── */}
      <nav className="sticky top-0 z-50 w-full px-6 py-4 flex items-center justify-between border-b border-white/5 bg-black/40 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Image
            src="/vibe-logo.jpg"
            alt="VIBE"
            width={2480}
            height={610}
            className="h-8 w-auto"
          />
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] bg-[#6D28D9]/20 text-[#A78BFA] border border-[#6D28D9]/30 px-2.5 py-1 rounded-full">
            <Crown className="w-3 h-3" />
            President Portal
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:block text-sm text-white/45 truncate max-w-[180px]">
            {profile?.full_name}
          </span>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 text-xs text-white/50 hover:text-white border border-white/10 hover:border-white/30 rounded-full px-3 py-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </nav>

      <main className="max-w-4xl mx-auto px-6 py-10 space-y-10">
        {/* ── Welcome ── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <p className="text-white/40 text-xs uppercase tracking-[0.2em] font-semibold mb-1">
            Welcome back
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight">
            {profile?.full_name}
          </h1>
          <p className="text-white/45 mt-1 text-sm">
            {profile?.club_name}
            {profile?.designation ? ` · ${profile.designation}` : ''}
          </p>
        </motion.div>

        {/* ── Identity Pass (QR) ── */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.05 }}
        >
          <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl border border-white/8 bg-white/[0.03] p-6">
            {/* QR */}
            <div className="shrink-0 text-center">
              {profile?.email ? (
                <div className="bg-white p-3 rounded-2xl shadow-[0_0_30px_-10px_rgba(45,157,219,0.4)]">
                  <QRCodeSVG
                    value={`vibe:email:${profile.email}`}
                    size={150}
                    bgColor={'#ffffff'}
                    fgColor={'#000000'}
                    level={'Q'}
                    includeMargin={false}
                  />
                </div>
              ) : (
                <div className="w-[150px] h-[150px] flex items-center justify-center text-center text-xs text-red-400 px-4 border border-red-400/30 rounded-2xl">
                  Email missing — contact admin.
                </div>
              )}
            </div>
            {/* Caption */}
            <div className="min-w-0 text-center sm:text-left">
              <div className="flex items-center gap-2 justify-center sm:justify-start mb-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] bg-[#6D28D9]/15 text-[#A78BFA] border border-[#6D28D9]/30 px-2.5 py-1 rounded-full">
                  <Crown className="w-3 h-3" />
                  Identity Pass
                </span>
              </div>
              <h2 className="font-bold text-lg leading-tight">Your Identity Pass</h2>
              <p className="text-sm text-white/45 mt-1">
                Show this at event check-ins to log your attendance and earn points.
              </p>
              <p className="mt-3 text-[11px] text-white/35 font-mono break-all">
                {profile?.email}
              </p>
            </div>
          </div>
        </motion.section>

        {/* ── Club Pulse (presidential dashboard) ── */}
        {pulse && (() => {
          const month = activeReportMonth()
          const dl = deadlineState(month)
          const reported = pulse.projectCount > 0
          return (
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08 }}
            >
              <div className="flex items-center gap-3 mb-5">
                <div className="w-9 h-9 rounded-xl bg-[#6D28D9]/15 flex items-center justify-center ring-1 ring-[#6D28D9]/25 shrink-0">
                  <TrendingUp className="w-4 h-4 text-[#A78BFA]" />
                </div>
                <div>
                  <h2 className="font-bold text-lg leading-none">Club Pulse</h2>
                  <p className="text-xs text-white/40 mt-0.5">{profile?.club_name}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-5">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-white/40 font-semibold">Members</p>
                  <p className="text-3xl font-extrabold mt-1">{pulse.memberCount}</p>
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-5">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-white/40 font-semibold">{periodLabel(month)} projects</p>
                  <p className="text-3xl font-extrabold mt-1">{pulse.projectCount}</p>
                </div>
                <Link href="/secretary/projects" className="group rounded-2xl border border-white/8 bg-white/[0.03] hover:border-[#6D28D9]/40 hover:bg-[#6D28D9]/5 p-5 transition-all">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-white/40 font-semibold">Monthly report</p>
                    <ChevronRight className="w-4 h-4 text-white/25 group-hover:text-[#A78BFA] transition-colors" />
                  </div>
                  <span className={`mt-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] px-2.5 py-1 rounded-full border ${
                    reported
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : dl.status === 'overdue'
                      ? 'bg-red-500/15 text-red-300 border-red-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}>
                    {reported ? <CheckCircle2 className="w-3 h-3" /> : <TriangleAlert className="w-3 h-3" />}
                    {reported ? 'Submitted' : dl.status === 'overdue' ? `${dl.days}d overdue` : `${dl.days}d left`}
                  </span>
                  <p className="text-xs text-white/40 mt-2 inline-flex items-center gap-1">
                    <ClipboardList className="w-3 h-3" /> Manage club reports
                  </p>
                </Link>
              </div>
            </motion.section>
          )
        })()}

        {/* ── Membership requests (approval queue) ── */}
        {requests.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.09 }}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded-xl bg-[#F2A410]/15 flex items-center justify-center ring-1 ring-[#F2A410]/30 shrink-0">
                <UserPlus className="w-4 h-4 text-[#F2A410]" />
              </div>
              <div className="flex-1">
                <h2 className="font-bold text-lg leading-none">
                  Membership requests
                  <span className="ml-2 align-middle text-[11px] font-bold bg-[#F2A410]/20 text-[#F2A410] px-2 py-0.5 rounded-full">{requests.length}</span>
                </h2>
                <p className="text-xs text-white/40 mt-0.5">New members waiting for your approval</p>
              </div>
            </div>
            <div className="space-y-3">
              {requests.map((req) => (
                <div key={req.id} className="rounded-2xl border border-[#F2A410]/20 bg-[#F2A410]/[0.04] p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white">{req.full_name}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs text-white/45">
                        <span className="font-mono break-all">{req.email}</span>
                        <span>{req.phone_number}</span>
                        {req.ri_id && <span>RI {req.ri_id}</span>}
                        <span className="text-white/30">
                          {new Date(req.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => actOnRequest(req, 'approve')}
                        disabled={actingOn === req.id}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-semibold rounded-xl px-4 py-2 transition-colors"
                      >
                        {actingOn === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        Approve
                      </button>
                      <button
                        onClick={() => actOnRequest(req, 'reject')}
                        disabled={actingOn === req.id}
                        className="inline-flex items-center gap-1.5 text-white/55 hover:text-red-300 border border-white/10 hover:border-red-400/40 hover:bg-red-500/10 text-sm rounded-xl px-3.5 py-2 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.section>
        )}

        <AwardsCard />

        {/* ── DRC Events ── */}
        {drc && <DrcBookings initial={drc} />}

        {/* ── Add Member ── */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Link href="/dashboard/add-member">
            <div className="group flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[0.03] hover:border-[#6D28D9]/40 hover:bg-[#6D28D9]/5 p-6 transition-all cursor-pointer">
              <div className="w-12 h-12 rounded-2xl bg-[#6D28D9]/15 flex items-center justify-center ring-1 ring-[#6D28D9]/25 shrink-0">
                <UserPlus className="w-5 h-5 text-[#A78BFA]" />
              </div>
              <div className="flex-1">
                <h2 className="font-bold text-lg leading-none">Add New Member</h2>
                <p className="text-sm text-white/40 mt-1">
                  Recruit a new member to the district and link them to your club.
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-white/25 group-hover:text-[#A78BFA] transition-colors shrink-0" />
            </div>
          </Link>
        </motion.section>
      </main>

    </div>
  )
}
