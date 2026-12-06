import { motion } from 'framer-motion'
import { Activity, Bot, Building2, ChevronRight, Crosshair, FlaskConical, ShieldAlert, Siren, TrendingUp, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LiveFeed } from '../components/LiveFeed'
import { RiskRings } from '../components/RiskRings'
import {
  Bar, Button, ErrorBox, Glass, Loading, Page, SectionTitle, Sparkline, Stat, ThreatBadge,
} from '../components/ui'
import type { Summary, ThreatType } from '../lib/api'
import { useApi } from '../lib/hooks'
import { BAND_HUE, THREAT, useChart } from '../lib/theme'

export function Overview() {
  const { data: s, error, reload } = useApi<Summary>('/api/summary')
  const ch = useChart()
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!s) return <Loading label="Scoring the organisation" />
  const { pal } = ch
  const types = Object.keys(THREAT) as ThreatType[]
  const flagged = s.bands.High + s.bands.Medium
  const healthy = Math.round((s.bands.Low / s.employees) * 100)

  return (
    <Page eyebrow={new Date(s.today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      title="Security Posture"
      subtitle={`${s.employees} employees monitored. Ranked by priority, which combines behaviour risk with damage potential.`}
      note="start with the top priorities ↓"
      actions={<Link to="/app/lab"><Button><FlaskConical className="size-4" /> Run a live scenario</Button></Link>}>

      {/* ---------------------------------------------------------- hero row */}
      <div className="grid gap-4 lg:grid-cols-[1.15fr_2fr]">
        <Glass tilt className="flex items-center gap-6 !p-6">
          <RiskRings score={healthy} size={150} showBand={false} label="Share of employees at low risk" />
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-label-2">Organisation health</div>
            <div className="mt-1 text-[22px] font-bold leading-tight tracking-tight">{healthy}% at low risk</div>
            <p className="mt-2 text-[13px] leading-relaxed text-label-2">
              {flagged} employee{flagged === 1 ? '' : 's'} need{flagged === 1 ? 's' : ''} review: <b style={{ color: pal.ink.red }}>{s.bands.High} high</b> and{' '}
              <b style={{ color: pal.ink.orange }}>{s.bands.Medium} medium</b>.
            </p>
            <Link to="/app/alerts" className="mt-3 inline-flex items-center text-[14px] font-semibold text-accent-ink">
              Review alerts <ChevronRight className="size-4" />
            </Link>
          </div>
        </Glass>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat label="High risk" value={s.bands.High} icon={Siren} hue="red" hint="needs review now" />
          <Stat label="Medium" value={s.bands.Medium} icon={ShieldAlert} hue="orange" hint="needs context" delay={0.05} />
          <Stat label="Act now" value={s.quadrants['Act now'] ?? 0} icon={Crosshair} hue="purple" hint="risk × impact" delay={0.1} />
          <Stat label="AI-era signals" value={s.ai_era_events_7d} icon={Bot} hue="yellow" hint="last 7 days" delay={0.15} />
        </div>
      </div>

      {/* ---------------------------------------------------------- trend + types */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Glass className="xl:col-span-2" delay={0.1}>
          <SectionTitle icon={TrendingUp} hue="blue" right="Last 30 days">Risk over time</SectionTitle>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={s.daily} margin={{ left: -24, right: 6, top: 6 }}>
                <defs>
                  <linearGradient id="ovAvg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={pal.c.blue} stopOpacity={0.35} /><stop offset="1" stopColor={pal.c.blue} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="ovHigh" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={pal.c.red} stopOpacity={0.3} /><stop offset="1" stopColor={pal.c.red} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={ch.grid} vertical={false} />
                <XAxis dataKey="date" tickFormatter={d => d.slice(5)} tick={ch.tick} axisLine={false} tickLine={false} minTickGap={28} />
                <YAxis tick={ch.tick} axisLine={false} tickLine={false} />
                <Tooltip {...ch.tooltip} cursor={{ stroke: pal.grid }} />
                <Area type="monotone" dataKey="avg" name="Average score" stroke={pal.c.blue} fill="url(#ovAvg)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="high" name="High-risk people" stroke={pal.c.red} fill="url(#ovHigh)" strokeWidth={2} />
                <Area type="monotone" dataKey="medium" name="Medium-risk people" stroke={pal.c.orange} fill="none" strokeWidth={1.5} strokeDasharray="4 4" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Glass>

        <Glass delay={0.15}>
          <SectionTitle icon={Crosshair} hue="purple">Threat types</SectionTitle>
          <div className="space-y-3">
            {types.map((t, i) => {
              const meta = THREAT[t]
              const n = s.threat_types[t]
              return (
                <motion.div key={t} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.08 }}
                  className="flex items-center gap-3 rounded-[16px] bg-fill-2 p-3">
                  <span className="grid size-11 place-items-center rounded-[12px]" style={{ background: `color-mix(in srgb, ${pal.c[meta.hue]} 18%, transparent)` }}>
                    <meta.icon className="size-5" style={{ color: pal.ink[meta.hue] }} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-semibold">{meta.label}</div>
                    <div className="truncate text-[12px] text-label-3">→ {meta.response}</div>
                  </div>
                  <span className="text-[26px] font-bold tabular-nums tracking-tight">{n}</span>
                </motion.div>
              )
            })}
          </div>
        </Glass>
      </div>

      {/* ---------------------------------------------------------- priorities + feed */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Glass className="!p-0 xl:col-span-2" delay={0.2}>
          <div className="p-5 pb-2">
            <SectionTitle icon={Siren} hue="red" right={<Link to="/app/alerts" className="font-semibold text-accent-ink">See all</Link>}>
              Top priorities
            </SectionTitle>
          </div>
          <ul>
            {s.top.map((u, i) => (
              <motion.li key={u.user_id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.06 }}>
                <Link to={`/app/users/${u.user_id}`}
                  className="mx-2 grid grid-cols-[auto_1fr_auto] items-center gap-4 rounded-[14px] px-3 py-3 transition hover:bg-fill-2 md:grid-cols-[auto_1.3fr_auto_110px_90px_auto]">
                  <RiskRings score={u.score} size={46} showBand={false} />
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-semibold">{u.pseudonym}</div>
                    <div className="truncate text-[13px] text-label-3">{u.role} · {u.department}</div>
                  </div>
                  <div className="hidden md:block"><ThreatBadge type={u.threat_type} status={u.threat_status} compact /></div>
                  <div className="hidden md:block">
                    <div className="mb-1 flex justify-between text-[11px] text-label-3"><span>Impact</span><span>{Math.round(u.impact)}</span></div>
                    <Bar value={u.impact} hue="purple" height={5} delay={0.3 + i * 0.05} />
                  </div>
                  <div className="hidden md:block"><Sparkline values={u.sparkline} hue={BAND_HUE[u.band]} width={86} /></div>
                  <ChevronRight className="size-4 text-label-3" />
                </Link>
              </motion.li>
            ))}
          </ul>
          <div className="h-3" />
        </Glass>

        <Glass delay={0.25}>
          <SectionTitle icon={Activity} hue="green" right={<span className="flex items-center gap-1.5"><span className="size-1.5 animate-pulse rounded-full bg-green" />Replaying today</span>}>
            Activity
          </SectionTitle>
          <LiveFeed rows={6} />
        </Glass>
      </div>

      {/* ---------------------------------------------------------- departments */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Glass className="xl:col-span-2" delay={0.3}>
          <SectionTitle icon={Building2} hue="indigo">By department</SectionTitle>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={s.by_department} margin={{ left: -24, right: 6 }} barGap={4}>
                <CartesianGrid stroke={ch.grid} vertical={false} />
                <XAxis dataKey="department" tick={ch.tick} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={ch.tick} axisLine={false} tickLine={false} />
                <Tooltip {...ch.tooltip} />
                <RBar dataKey="avg" name="Average" fill={pal.c.blue} radius={[8, 8, 8, 8]} maxBarSize={22} />
                <RBar dataKey="max" name="Highest" fill={pal.c.indigo} fillOpacity={0.45} radius={[8, 8, 8, 8]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Glass>
        <Glass delay={0.35}>
          <SectionTitle icon={Users} hue="teal">Risk bands</SectionTitle>
          <div className="space-y-4">
            {(['High', 'Medium', 'Low'] as const).map((b, i) => (
              <div key={b}>
                <div className="mb-1.5 flex items-center justify-between text-[14px]">
                  <span className="font-medium">{b}</span>
                  <span className="tabular-nums text-label-2">{s.bands[b]} of {s.employees}</span>
                </div>
                <Bar value={s.bands[b]} max={s.employees} hue={BAND_HUE[b]} height={8} delay={0.3 + i * 0.1} />
              </div>
            ))}
          </div>
          <p className="mt-5 text-[12px] leading-relaxed text-label-3">
            Low 0–29 · Medium 30–59 · High 60–100. Weights: rules {Math.round(s.weights.rules * 100)}%, baseline{' '}
            {Math.round(s.weights.baseline * 100)}%, anomaly {Math.round(s.weights.anomaly * 100)}%.
          </p>
        </Glass>
      </div>
    </Page>
  )
}
