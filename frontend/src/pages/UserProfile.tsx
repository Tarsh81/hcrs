import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronLeft, Clock, Eye, EyeOff, FlaskConical, History, Laptop, MapPin, ShieldCheck, Activity as ActivityIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { DiagnosisCard, ImpactCard, ReasonsCard, ScoreCard, WhatIfCard } from '../components/UserInsights'
import {
  BandBadge, Button, ErrorBox, Glass, IconSquare, Loading, Page, Segmented, SectionTitle, Sheet, ThreatBadge,
} from '../components/ui'
import { api, type UserDetail } from '../lib/api'
import { useToast } from '../components/Toast'
import { useApi } from '../lib/hooks'
import { COMPONENT_HUE, useChart } from '../lib/theme'

export function TrendChart({ d, height = 250 }: { d: UserDetail; height?: number }) {
  const ch = useChart()
  const { pal } = ch
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <LineChart data={d.trend} margin={{ left: -24, right: 6, top: 6 }}>
          <ReferenceArea y1={0} y2={29.5} fill={pal.c.green} fillOpacity={0.06} />
          <ReferenceArea y1={29.5} y2={59.5} fill={pal.c.orange} fillOpacity={0.07} />
          <ReferenceArea y1={59.5} y2={100} fill={pal.c.red} fillOpacity={0.07} />
          <CartesianGrid stroke={ch.grid} vertical={false} />
          <XAxis dataKey="date" tickFormatter={x => x.slice(5)} tick={ch.tick} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis domain={[0, 100]} tick={ch.tick} axisLine={false} tickLine={false} />
          <Tooltip {...ch.tooltip} cursor={{ stroke: pal.grid }} />
          {(['rules', 'baseline', 'anomaly'] as const).map(k => (
            <Line key={k} type="monotone" dataKey={k} name={k[0].toUpperCase() + k.slice(1)} stroke={pal.c[COMPONENT_HUE[k]]}
              strokeWidth={1.4} strokeOpacity={0.55} dot={false} />
          ))}
          <Line type="monotone" dataKey="score" name="HCRS score" stroke={pal.label} strokeWidth={2.6} dot={false} animationDuration={1300} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

type Tab = 'summary' | 'evidence' | 'activity'

export function UserProfile() {
  const { id = '' } = useParams()
  const { data: d, error, reload } = useApi<UserDetail>(`/api/users/${id}`)
  const [tab, setTab] = useState<Tab>('summary')
  const [revealOpen, setRevealOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [name, setName] = useState<string | null>(null)
  const [revealErr, setRevealErr] = useState<string | null>(null)
  const toast = useToast()

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!d) return <Loading label="Building the investigation" />

  const reveal = async () => {
    try {
      const r = await api.post<{ name: string }>(`/api/users/${id}/reveal`, { reason })
      setName(r.name); setRevealOpen(false); setReason(''); setRevealErr(null)
      toast({ tone: 'info', text: 'Identity revealed. Your reason was added to the audit log.' })
    } catch (e) { setRevealErr(e instanceof Error ? e.message : String(e)) }
  }

  return (
    <Page
      eyebrow={<Link to="/app/alerts" className="inline-flex items-center hover:underline"><ChevronLeft className="-ml-1 size-4" />Alerts</Link>}
      title={<span className="flex items-center gap-3">{name ?? d.pseudonym}{name && <span className="text-[15px] font-medium text-label-3">{d.pseudonym}</span>}</span>}
      subtitle={<span className="flex flex-wrap items-center gap-2">
        {d.role} · {d.department} · privilege {d.privilege}/5
        <BandBadge band={d.band} /><ThreatBadge type={d.threat_type} status={d.threat_status} />
      </span>}
      actions={<>
        <Link to={`/app/lab?user=${d.user_id}`}><Button variant="gray"><FlaskConical className="size-4" /> Simulate</Button></Link>
        {name
          ? <Button variant="gray" onClick={() => setName(null)}><EyeOff className="size-4" /> Hide identity</Button>
          : <Button variant="destructive" onClick={() => setRevealOpen(true)}><Eye className="size-4" /> Reveal identity</Button>}
      </>}>

      <Segmented<Tab> value={tab} onChange={setTab} options={[
        { value: 'summary', label: 'Summary' },
        { value: 'evidence', label: `Evidence · ${d.reasons.rules.length + d.reasons.baseline.length}` },
        { value: 'activity', label: 'Activity' },
      ]} />

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }} className="space-y-4">
          {tab === 'summary' && (
            <>
              <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
                <ScoreCard d={d} />
                <DiagnosisCard diag={d.diagnosis} delay={0.05} />
              </div>
              <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
                <Glass delay={0.1}>
                  <SectionTitle icon={History} hue="blue" right="Shaded by band">30-day history</SectionTitle>
                  <TrendChart d={d} />
                </Glass>
                <ImpactCard d={d} delay={0.15} />
              </div>
            </>
          )}

          {tab === 'evidence' && (
            <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
              <ReasonsCard d={d} />
              <div className="space-y-4">
                <WhatIfCard d={d} delay={0.05} />
                <Glass delay={0.1}>
                  <SectionTitle icon={ShieldCheck} hue="green">How to read this</SectionTitle>
                  <p className="text-[13px] leading-relaxed text-label-2">
                    Rules are fixed, transparent conditions. Baseline items compare today with this person's own normal
                    (and a frozen reference, so slow drift can't hide). Model items show which features made the
                    Isolation Forest flag the day. A high score is a reason to look, not proof of wrongdoing.
                  </p>
                </Glass>
              </div>
            </div>
          )}

          {tab === 'activity' && (
            <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
              <Glass>
                <SectionTitle icon={ActivityIcon} hue="green" right={`${d.events.length} most recent`}>Activity timeline</SectionTitle>
                <ol className="overflow-hidden rounded-[16px] bg-fill-2">
                  {d.events.map((e, i) => (
                    <li key={i} className="flex items-center gap-3 border-b border-separator px-3.5 py-2.5 last:border-0">
                      <span className={`size-2 shrink-0 rounded-full ${e.risky ? 'bg-red' : 'bg-label-3/50'}`} />
                      <span className={`min-w-0 flex-1 truncate text-[14px] ${e.risky ? 'font-medium' : 'text-label-2'}`}>{e.description}</span>
                      {e.simulated && <span className="rounded-full bg-pink/15 px-2 py-0.5 text-[10px] font-bold uppercase text-pink">sim</span>}
                      <span className="shrink-0 text-[12px] tabular-nums text-label-3">{e.ts.slice(5, 16).replace('T', ' ')}</span>
                    </li>
                  ))}
                </ol>
              </Glass>
              <Glass delay={0.05} className="h-fit">
                <SectionTitle icon={MapPin} hue="indigo">Usual pattern</SectionTitle>
                <ul className="space-y-3 text-[14px]">
                  <li className="flex items-center gap-3"><IconSquare icon={MapPin} hue="blue" size={28} /> Signs in from {d.profile.home_city}</li>
                  <li className="flex items-center gap-3"><IconSquare icon={Laptop} hue="gray" size={28} /> {d.profile.devices.join(', ')}</li>
                  <li className="flex items-center gap-3"><IconSquare icon={Clock} hue="orange" size={28} />
                    {d.shift === 'night' ? 'Night shift · 21:00–06:00' : 'Day shift · 09:00–18:00'}</li>
                </ul>
              </Glass>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <Sheet open={revealOpen} onClose={() => setRevealOpen(false)} labelledBy="reveal-title">
        <IconSquare icon={Eye} hue="red" size={44} />
        <h2 id="reveal-title" className="mt-4 text-[20px] font-bold tracking-tight">Reveal this person's identity?</h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-label-2">
          Analysts work with pseudonyms by default. Your reason will be recorded in the audit log.
        </p>
        <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} autoFocus
          placeholder="e.g. High-severity alert escalated to incident response, ticket #4821"
          className="neu-in mt-4 w-full rounded-[14px] bg-fill p-3 text-[14px] placeholder:text-label-3 focus:outline-none focus:ring-[3px] focus:ring-accent/30" />
        {revealErr && <p className="mt-2 text-[12px] text-red-ink">{revealErr}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="gray" size="lg" onClick={() => setRevealOpen(false)}>Cancel</Button>
          <Button variant="filled" size="lg" className="!bg-red !shadow-red/40" disabled={reason.trim().length < 10} onClick={reveal}>Reveal & log</Button>
        </div>
      </Sheet>
    </Page>
  )
}
