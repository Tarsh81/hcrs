import { ChevronRight, Coffee, Crosshair, Eye, Info, ScatterChart as ScatterIcon, Search } from 'lucide-react'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import {
  CartesianGrid, Cell, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import { BandBadge, ErrorBox, Glass, IconSquare, Loading, Page, SectionTitle, ThreatBadge } from '../components/ui'
import type { Band, ThreatType } from '../lib/api'
import { useApi } from '../lib/hooks'
import { BAND_HUE, NO_THREAT, QUADRANT_HUE, THREAT, useChart, useTheme } from '../lib/theme'

interface Point {
  user_id: string; pseudonym: string; department: string; job: string; score: number; band: Band
  impact: number; quadrant: string; threat_type: ThreatType | null; priority: number
}

const QUADS = [
  { q: 'Act now', icon: Crosshair, text: 'High risk and high damage potential. Respond first.' },
  { q: 'Investigate', icon: Search, text: 'High risk, but a limited blast radius.' },
  { q: 'Watch closely', icon: Eye, text: 'Calm for now, but holds a lot of access.' },
  { q: 'Routine', icon: Coffee, text: 'Low risk and low impact.' },
]

function Tip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="glass-strong rounded-[14px] p-3 text-[12px]">
      <div className="text-[14px] font-semibold">{p.pseudonym}</div>
      <div className="text-label-3">{p.job} · {p.department}</div>
      <div className="mt-2 flex items-center gap-1.5"><BandBadge band={p.band} /><ThreatBadge type={p.threat_type} compact /></div>
      <div className="mt-2 tabular-nums text-label-2">Risk {p.score.toFixed(0)} · Impact {p.impact.toFixed(0)}</div>
    </div>
  )
}

type Focus = { kind: 'quadrant' | 'threat'; key: string } | null

/** Hover (or tap / focus) to open a list of the people behind a card or legend chip.
 *  The list appears where the pointer comes to rest, then stays put so the mouse can travel into it. */
function HoverList({ people, title, onOpen, onClose, children, className }: {
  people: Point[]; title: string; onOpen: () => void; onClose: () => void; children: ReactNode; className?: string
}) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const last = useRef({ x: 0, y: 0 })
  const dwell = useRef<number | undefined>(undefined)
  const leave = useRef<number | undefined>(undefined)
  const pop = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const { pal } = useTheme()
  const open = at !== null

  const openAt = (x: number, y: number) => { window.clearTimeout(leave.current); setAt({ x, y }); onOpen() }
  const close = () => { window.clearTimeout(dwell.current); setAt(null); setPos(null); onClose() }
  const scheduleClose = () => { window.clearTimeout(dwell.current); leave.current = window.setTimeout(close, 180) }
  const cancelClose = () => window.clearTimeout(leave.current)

  // place next to the pointer, flipped / clamped so the whole list stays on screen
  useLayoutEffect(() => {
    if (!at || !pop.current) return
    const r = pop.current.getBoundingClientRect(), m = 12, gap = 14
    let left = at.x + gap, top = at.y - 24
    if (left + r.width > window.innerWidth - m) left = at.x - gap - r.width
    left = Math.max(m, Math.min(left, window.innerWidth - r.width - m))
    top = Math.max(m, Math.min(top, window.innerHeight - r.height - m))
    setPos({ left, top })
  }, [at])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const onScroll = () => close()
    window.addEventListener('keydown', onKey); window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = [...people].sort((a, b) => b.priority - a.priority)
  return (
    <div className={clsx('relative', className)}
      onMouseMove={e => {
        last.current = { x: e.clientX, y: e.clientY }
        if (open) return cancelClose()
        window.clearTimeout(dwell.current) // wait until the pointer settles, then open right there
        dwell.current = window.setTimeout(() => openAt(last.current.x, last.current.y), 160)
      }}
      onMouseLeave={scheduleClose}>
      <button ref={trigger} type="button" className="block w-full text-left" aria-expanded={open} aria-haspopup="dialog"
        onClick={e => {
          if (open) return close()
          const r = trigger.current!.getBoundingClientRect()
          openAt(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2) // keyboard clicks report 0,0
        }}>
        {children}
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div ref={pop} role="dialog" aria-label={title} onMouseEnter={cancelClose} onMouseLeave={scheduleClose}
              initial={{ opacity: 0, scale: 0.94, filter: 'blur(4px)' }} animate={{ opacity: pos ? 1 : 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.96, filter: 'blur(3px)' }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              style={{ position: 'fixed', left: pos?.left ?? at.x, top: pos?.top ?? at.y, transformOrigin: 'top left' }}
              className="liquid glass-strong z-[60] w-[300px] max-w-[calc(100vw-24px)] rounded-[20px] p-2">
              <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1">
                <span className="text-[13px] font-semibold">{title}</span>
                <span className="text-[12px] text-label-3">{people.length} {people.length === 1 ? 'person' : 'people'}</span>
              </div>
              {!people.length && <p className="px-2.5 py-4 text-center text-[13px] text-label-3">No one here right now.</p>}
              <ul className="max-h-[300px] overflow-y-auto">
                {sorted.map((p, i) => (
                  <motion.li key={p.user_id} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i * 0.025, 0.25) }}>
                    <Link to={`/app/users/${p.user_id}`} className="group flex items-center gap-2.5 rounded-[12px] px-2.5 py-2 transition hover:bg-fill-2">
                      <span className="w-8 shrink-0 rounded-full py-0.5 text-center text-[11px] font-bold tabular-nums text-white"
                        style={{ background: pal.c[BAND_HUE[p.band]] }}>{Math.round(p.score)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{p.pseudonym}</span>
                        <span className="block truncate text-[11px] text-label-3">{p.job} · impact {Math.round(p.impact)}</span>
                      </span>
                      <ThreatBadge type={p.threat_type} compact />
                      <ChevronRight className="size-3.5 shrink-0 text-label-3 transition group-hover:translate-x-0.5" />
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>, document.body)}
    </div>
  )
}

export function Matrix() {
  const { data: raw, error, reload } = useApi<(Omit<Point, 'job'> & { role: string })[]>('/api/matrix')
  const nav = useNavigate()
  const [focus, setFocus] = useState<Focus>(null)
  const ch = useChart()
  const { pal } = ch
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!raw) return <Loading />
  // Recharts spreads data fields onto SVG nodes, so a field called "role" becomes an invalid ARIA role
  const data: Point[] = raw.map(({ role, ...rest }) => ({ ...rest, job: role }))
  const q = (name: string) => pal.c[QUADRANT_HUE[name]]
  const inFocus = (p: Point) => !focus || (focus.kind === 'quadrant' ? p.quadrant === focus.key : (p.threat_type ?? 'none') === focus.key)

  return (
    <Page title="Risk × damage matrix" note="hover a card to see who →"
      subtitle="Most tools rank people by behaviour alone. HCRS also asks how much damage the account could do, so a risky administrator outranks a risky intern.">
      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <Glass>
          <SectionTitle icon={ScatterIcon} hue="purple" right="Hover a card or legend to see who">Every employee, one dot</SectionTitle>
          <div className="h-[460px] sm:h-[540px]">
            <ResponsiveContainer>
              <ScatterChart margin={{ top: 10, right: 16, bottom: 30, left: 0 }}>
                <ReferenceArea x1={50} x2={100} y1={30} y2={100} fill={q('Act now')} fillOpacity={0.08} />
                <ReferenceArea x1={0} x2={50} y1={30} y2={100} fill={q('Investigate')} fillOpacity={0.07} />
                <ReferenceArea x1={50} x2={100} y1={0} y2={30} fill={q('Watch closely')} fillOpacity={0.06} />
                <ReferenceArea x1={0} x2={50} y1={0} y2={30} fill={q('Routine')} fillOpacity={0.05} />
                <ReferenceLine x={50} stroke={pal.label3} strokeOpacity={0.4} strokeDasharray="4 4" />
                <ReferenceLine y={30} stroke={pal.label3} strokeOpacity={0.4} strokeDasharray="4 4" />
                <CartesianGrid stroke={ch.grid} />
                <XAxis type="number" dataKey="impact" domain={[0, 100]} name="Impact" tick={ch.tick} axisLine={false} tickLine={false}
                  label={{ value: 'Damage potential →', position: 'bottom', fill: pal.label2, fontSize: 12, offset: 10 }} />
                <YAxis type="number" dataKey="score" domain={[0, 100]} name="Risk" tick={ch.tick} axisLine={false} tickLine={false}
                  label={{ value: 'Behaviour risk →', angle: -90, position: 'insideLeft', fill: pal.label2, fontSize: 12, offset: 20 }} />
                <ZAxis type="number" dataKey="priority" range={[60, 420]} />
                <Tooltip content={<Tip />} cursor={{ strokeDasharray: '3 3', stroke: pal.label3 }} />
                <Scatter data={data} onClick={(p: unknown) => nav(`/app/users/${(p as Point).user_id}`)} animationDuration={1000}>
                  {data.map(p => {
                    const c = pal.c[p.threat_type ? THREAT[p.threat_type].hue : NO_THREAT.hue]
                    const on = inFocus(p)
                    return <Cell key={p.user_id} fill={c} fillOpacity={!on ? 0.08 : p.threat_type || focus ? 0.9 : 0.35}
                      stroke={p.threat_type ? '#fff' : c} strokeOpacity={on ? 1 : 0.15}
                      strokeWidth={p.threat_type ? 1.5 : 1} cursor="pointer" style={{ transition: 'fill-opacity .2s, stroke-opacity .2s' }} />
                  })}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] text-label-2">
            {([...(Object.keys(THREAT) as ThreatType[]), 'none'] as const).map(t => {
              const meta = t === 'none' ? { ...NO_THREAT, short: 'No pattern' } : THREAT[t]
              const people = data.filter(p => (p.threat_type ?? 'none') === t)
              return (
                <HoverList key={t} people={people} title={meta.label}
                  onOpen={() => setFocus({ kind: 'threat', key: t })} onClose={() => setFocus(null)}>
                  <span className={clsx('flex items-center gap-1.5 rounded-full px-2.5 py-1 transition hover:bg-fill',
                    focus?.key === t && 'bg-fill text-label')}>
                    <span className="size-2.5 rounded-full" style={{ background: pal.c[meta.hue], opacity: t === 'none' ? 0.5 : 1 }} />
                    {meta.short} <span className="tabular-nums text-label-3">{people.length}</span>
                  </span>
                </HoverList>
              )
            })}
          </div>
        </Glass>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 xl:content-start">
          {QUADS.map((x, i) => {
            const people = data.filter(p => p.quadrant === x.q)
            return (
              <HoverList key={x.q} people={people} title={x.q}
                onOpen={() => setFocus({ kind: 'quadrant', key: x.q })} onClose={() => setFocus(null)}>
                <Glass delay={0.05 * i} hover tilt className={clsx('!p-4 transition-shadow', focus?.key === x.q && 'ring-2 ring-accent')}>
                  <div className="flex items-center gap-3">
                    <IconSquare icon={x.icon} hue={QUADRANT_HUE[x.q]} size={32} />
                    <span className="flex-1 text-[15px] font-semibold">{x.q}</span>
                    <span className="text-[28px] font-bold tabular-nums tracking-tight">{people.length}</span>
                  </div>
                  <p className="mt-2 text-[12px] leading-snug text-label-3">{x.text}</p>
                </Glass>
              </HoverList>
            )
          })}
          <Glass delay={0.25} className="!p-4 sm:col-span-2 xl:col-span-1">
            <div className="flex gap-2.5 text-[12px] leading-relaxed text-label-2">
              <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" />
              <span>Colour shows the diagnosed threat type and size shows priority. Impact is 40% privilege, 35% data sensitivity and 25% reach.</span>
            </div>
          </Glass>
        </div>
      </div>
    </Page>
  )
}
