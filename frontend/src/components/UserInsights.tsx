import { motion } from 'framer-motion'
import { Brain, CircleCheck, Crosshair, GitBranch, ListChecks, Network, Sparkles, Wand2 } from 'lucide-react'
import type { Diagnosis, ThreatType, UserDetail } from '../lib/api'
import { BAND_HUE, COMPONENT_HUE, NO_THREAT, SENSITIVITY_HUE, THREAT, useTheme } from '../lib/theme'
import { RiskRings } from './RiskRings'
import { BandBadge, Bar, Empty, Glass, IconSquare, SectionTitle, Tint, ease } from './ui'

export function ScoreCard({ d, delay = 0 }: { d: UserDetail; delay?: number }) {
  const { pal } = useTheme()
  const total = d.breakdown.components.reduce((a, c) => a + c.points, 0)
  return (
    <Glass delay={delay} className="!p-6">
      <div className="flex flex-col items-center gap-6 sm:flex-row">
        <RiskRings score={d.score} size={190} components={d.breakdown.components} />
        <div className="w-full min-w-0 flex-1">
          <div className="text-[13px] font-medium text-label-2">How the score is built</div>
          <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full" style={{ background: pal.track }} aria-hidden>
            {d.breakdown.components.map((c, i) => (
              <motion.div key={c.key} style={{ background: pal.c[COMPONENT_HUE[c.key]] }}
                initial={{ width: 0 }} animate={{ width: `${c.points}%` }} transition={{ duration: 0.9, delay: delay + 0.3 + i * 0.12, ease }} />
            ))}
          </div>
          <ul className="mt-4 space-y-2.5">
            {d.breakdown.components.map(c => (
              <li key={c.key} className="flex items-center gap-2.5 text-[14px]">
                <span className="size-2.5 rounded-full" style={{ background: pal.c[COMPONENT_HUE[c.key]] }} />
                <span className="font-medium">{c.label}</span>
                <span className="text-[12px] text-label-3">{Math.round(c.raw)} × {Math.round(c.weight * 100)}%</span>
                <span className="ml-auto font-semibold tabular-nums">+{c.points.toFixed(1)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-separator pt-3 text-[13px]">
            <span className="text-label-3">
              Peak {d.breakdown.date}{d.breakdown.decay_factor < 1 ? ` · ${total.toFixed(1)} × decay ${d.breakdown.decay_factor}` : ''}
            </span>
            <span className="text-[15px] font-bold tabular-nums">{d.score.toFixed(1)}</span>
          </div>
        </div>
      </div>
    </Glass>
  )
}

export function DiagnosisCard({ diag, delay = 0 }: { diag: Diagnosis; delay?: number }) {
  const { pal } = useTheme()
  const meta = diag.label ? THREAT[diag.label] : NO_THREAT
  return (
    <Glass delay={delay} className="relative overflow-hidden">
      <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full blur-3xl"
        style={{ background: pal.c[meta.hue], opacity: 0.22 }} />
      <SectionTitle icon={Crosshair} hue="purple">Diagnosis</SectionTitle>
      <div className="flex items-center gap-4">
        <motion.div initial={{ scale: 0.5, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', delay: delay + 0.2 }}>
          <IconSquare icon={meta.icon} hue={meta.hue} size={52} />
        </motion.div>
        <div className="min-w-0">
          <div className="text-[20px] font-bold leading-tight tracking-tight">{diag.title}</div>
          <p className="mt-0.5 text-[13px] leading-snug text-label-2">{diag.summary}</p>
        </div>
      </div>
      <div className="mt-5 space-y-2.5">
        {(Object.keys(THREAT) as ThreatType[]).map((k, i) => (
          <div key={k} className="grid grid-cols-[96px_1fr_38px] items-center gap-3 text-[12px]">
            <span className="text-label-2">{THREAT[k].short}</span>
            <Bar value={diag.probabilities[k] * 100} hue={THREAT[k].hue} delay={delay + 0.3 + i * 0.08} />
            <span className="text-right font-semibold tabular-nums">{Math.round(diag.probabilities[k] * 100)}%</span>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-[16px] bg-fill-2 p-3.5">
        <div className="caption mb-2">Recommended response</div>
        <ul className="space-y-2">
          {diag.actions.map((a, i) => (
            <motion.li key={a} className="flex gap-2 text-[13px] leading-snug" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: delay + 0.5 + i * 0.08 }}>
              <CircleCheck className="mt-0.5 size-4 shrink-0" style={{ color: pal.c[meta.hue] }} /> {a}
            </motion.li>
          ))}
        </ul>
      </div>
    </Glass>
  )
}

export function ImpactCard({ d, delay = 0 }: { d: UserDetail; delay?: number }) {
  const { pal } = useTheme()
  const im = d.impact_detail
  const labels: Record<string, string> = { privilege: 'Privilege', data_sensitivity: 'Data sensitivity', reach: 'Reach' }
  return (
    <Glass delay={delay}>
      <SectionTitle icon={Network} hue="teal" right={<Tint hue="blue">{d.quadrant}</Tint>}>Damage potential</SectionTitle>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[44px] font-bold leading-none tracking-[-0.04em]">{Math.round(im.score)}</span>
        <span className="text-[15px] text-label-3">/ 100</span>
      </div>
      <div className="mt-4 space-y-3">
        {Object.entries(im.factors).map(([k, f], i) => (
          <div key={k}>
            <div className="mb-1 flex justify-between text-[12px]">
              <span className="text-label-2">{labels[k]} <span className="text-label-3">· {f.value}</span></span>
              <span className="font-semibold tabular-nums">+{f.points}</span>
            </div>
            <Bar value={f.points} max={f.weight * 100} hue="teal" delay={delay + 0.2 + i * 0.08} />
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {im.systems.map(s => {
          const h = SENSITIVITY_HUE[s.sensitivity]
          return (
            <span key={s.id} className="rounded-full px-2.5 py-1 text-[11px] font-semibold" title={`Sensitivity ${s.sensitivity}/5`}
              style={{ color: pal.ink[h], background: `color-mix(in srgb, ${pal.c[h]} 14%, transparent)` }}>
              {s.name}
            </span>
          )
        })}
      </div>
      <p className="mt-3 text-[12px] text-label-3">
        {im.lateral_count} colleague{im.lateral_count === 1 ? '' : 's'} reachable through shared sensitive systems.
      </p>
    </Glass>
  )
}

export function ReasonsCard({ d, delay = 0 }: { d: UserDetail; delay?: number }) {
  const { pal } = useTheme()
  const groups = [
    { key: 'rules', icon: ListChecks, title: 'Rules that fired', items: d.reasons.rules },
    { key: 'baseline', icon: GitBranch, title: 'Unusual for this person', items: d.reasons.baseline },
    { key: 'anomaly', icon: Brain, title: 'What the model noticed', items: d.reasons.anomaly },
  ]
  const empty = groups.every(g => !g.items.length)
  return (
    <Glass delay={delay}>
      <SectionTitle icon={Sparkles} hue="blue" right={`Peak day ${d.breakdown.date}`}>Evidence</SectionTitle>
      {empty && <Empty icon={CircleCheck} title="Nothing unusual" text="No risk signals on the peak day." />}
      <div className="space-y-5">
        {groups.filter(g => g.items.length).map(g => {
          const hue = COMPONENT_HUE[g.key]
          return (
            <div key={g.key}>
              <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold" style={{ color: pal.ink[hue] }}>
                <g.icon className="size-4" /> {g.title}
              </div>
              <ul className="overflow-hidden rounded-[16px] bg-fill-2">
                {g.items.map((r, i) => (
                  <motion.li key={r.code} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay + 0.1 + i * 0.04 }}
                    className="flex items-start justify-between gap-3 border-b border-separator px-3.5 py-2.5 last:border-0">
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium">{r.title}
                        {r.code.startsWith('R') && <span className="ml-2 text-[11px] font-semibold text-label-3">{r.code}</span>}
                      </div>
                      <div className="text-[12px] leading-snug text-label-3">{r.detail}</div>
                    </div>
                    {r.points !== undefined && <span className="shrink-0 text-[14px] font-semibold tabular-nums" style={{ color: pal.ink[hue] }}>+{r.points}</span>}
                    {r.share !== undefined && <span className="shrink-0 text-[12px] tabular-nums text-label-3">−{r.share}</span>}
                  </motion.li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </Glass>
  )
}

export function WhatIfCard({ d, delay = 0 }: { d: UserDetail; delay?: number }) {
  const { pal } = useTheme()
  if (!d.what_if.length) return null
  return (
    <Glass delay={delay}>
      <SectionTitle icon={Wand2} hue="indigo">What would change the score?</SectionTitle>
      <p className="-mt-2 mb-3 text-[12px] text-label-3">The peak-day score if each behaviour had not happened.</p>
      <ul className="overflow-hidden rounded-[16px] bg-fill-2">
        {d.what_if.map(w => (
          <li key={w.code} className="flex items-center gap-3 border-b border-separator px-3.5 py-2.5 text-[13px] last:border-0">
            <span className="min-w-0 flex-1 truncate">Without <b>{w.title.toLowerCase()}</b></span>
            <span className="tabular-nums text-label-3">−{w.drop}</span>
            <span className="w-9 text-right font-semibold tabular-nums" style={{ color: pal.ink[BAND_HUE[w.band_without]] }}>{Math.round(w.score_without)}</span>
            <BandBadge band={w.band_without} />
          </li>
        ))}
      </ul>
    </Glass>
  )
}
