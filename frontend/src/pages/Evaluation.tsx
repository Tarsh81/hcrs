import { motion } from 'framer-motion'
import { FlaskConical, Gauge, Grid3x3, Info, Scale, ShieldCheck, Target, Users } from 'lucide-react'
import { Bar as RBar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Bar, ErrorBox, Glass, IconSquare, Loading, Page, SectionTitle, Stat } from '../components/ui'
import type { ThreatType } from '../lib/api'
import { useApi } from '../lib/hooks'
import { THREAT, useChart } from '../lib/theme'

interface TM { threshold: number; precision: number; recall: number; f1: number; false_positive_rate: number; tp: number; fp: number; fn: number; tn: number }
interface Ev {
  disclaimer: string
  day_level: { positives: number; negatives: number; pr_auc: number; roc_auc: number; at_medium: TM; at_high: TM }
  per_type: { type: ThreatType; days: number; detected_medium: number; detected_high: number; avg_score: number }[]
  ablation: { variant: string; pr_auc: number; roc_auc: number }[]
  weight_search: { best: Record<string, number>; current: Record<string, number>; note: string }
  baseline_guard: null | {
    insider_days: number; baseline_signal_with_guard: number; baseline_signal_without_guard: number
    detected_medium_with_guard: number; detected_medium_without_guard: number
  }
  user_level: {
    threat_users: number; total_users: number; at_medium: TM; at_high: TM; diagnosis_accuracy: number
    diagnosis_confusion: Record<ThreatType, Record<string, number>>
    benign_traveller: { user_id: string; score: number; band: string } | null
  }
  fairness: { by_shift: { group: string; fpr_medium: number; days: number }[]; by_department: { group: string; fpr_medium: number; days: number }[] }
}

const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`

export function Evaluation() {
  const { data: e, error, reload } = useApi<Ev>('/api/evaluation')
  const ch = useChart()
  const { pal } = ch
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!e) return <Loading label="Running the evaluation" />
  const types = Object.keys(THREAT) as ThreatType[]
  const g = e.baseline_guard

  return (
    <Page title="Evaluation" subtitle="How well HCRS finds the threats hidden in the simulated organisation, and whether each part earns its place.">
      <Glass className="!py-3.5">
        <div className="flex gap-2.5 text-[13px] leading-relaxed text-label-2">
          <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" /> {e.disclaimer}
        </div>
      </Glass>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="PR-AUC" value={e.day_level.pr_auc} decimals={3} icon={Target} hue="blue"
          hint={`${e.day_level.positives} threat days, ${e.day_level.negatives} normal`} />
        <Stat label="Precision at Medium" value={e.day_level.at_medium.precision * 100} decimals={1} suffix="%" icon={ShieldCheck} hue="green" delay={0.05}
          hint={`${e.day_level.at_medium.fp} false alarms`} />
        <Stat label="Recall at Medium" value={e.day_level.at_medium.recall * 100} decimals={1} suffix="%" icon={Gauge} hue="orange" delay={0.1}
          hint={`${e.day_level.at_medium.tp} of ${e.day_level.positives} threat days`} />
        <Stat label="Diagnosis accuracy" value={e.user_level.diagnosis_accuracy * 100} decimals={0} suffix="%" icon={Users} hue="purple" delay={0.15}
          hint="flagged threat users, correct type" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Glass delay={0.05}>
          <SectionTitle icon={FlaskConical} hue="pink" right="PR-AUC">Does each signal earn its weight?</SectionTitle>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={e.ablation} layout="vertical" margin={{ left: 0, right: 36 }}>
                <CartesianGrid stroke={ch.grid} horizontal={false} />
                <XAxis type="number" domain={[0, 1]} tick={ch.tick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="variant" width={170} tick={{ ...ch.tick, fill: pal.label2, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip {...ch.tooltip} />
                <RBar dataKey="pr_auc" name="PR-AUC" radius={[0, 8, 8, 0]} maxBarSize={22} animationDuration={1200}
                  label={{ position: 'right', fill: pal.label2, fontSize: 11, formatter: (v: unknown) => Number(v).toFixed(3) }}>
                  {e.ablation.map(a => <Cell key={a.variant} fill={a.variant.startsWith('HCRS') ? pal.c.blue : pal.c.gray} fillOpacity={a.variant.startsWith('HCRS') ? 1 : 0.45} />)}
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-label-3">
            Weight search (step 0.05): the best mix is rules {e.weight_search.best.rules}, baseline {e.weight_search.best.baseline}, anomaly{' '}
            {e.weight_search.best.anomaly}, with PR-AUC {e.weight_search.best.pr_auc}. The chosen 55/25/20 scores {e.weight_search.current.pr_auc}.{' '}
            {e.weight_search.note}
          </p>
        </Glass>

        <Glass delay={0.1}>
          <SectionTitle icon={Target} hue="blue">Detection by threat type</SectionTitle>
          <div className="space-y-5">
            {e.per_type.map((t, i) => {
              const m = THREAT[t.type]
              return (
                <div key={t.type}>
                  <div className="mb-2 flex items-center gap-2.5">
                    <IconSquare icon={m.icon} hue={m.hue} size={26} />
                    <span className="text-[14px] font-semibold">{m.label}</span>
                    <span className="ml-auto text-[12px] text-label-3">{t.days} days · avg {t.avg_score}</span>
                  </div>
                  <div className="grid grid-cols-[84px_1fr_44px] items-center gap-x-3 gap-y-2 text-[12px]">
                    <span className="text-label-2">Medium+</span><Bar value={t.detected_medium * 100} hue={m.hue} height={8} delay={0.2 + i * 0.1} />
                    <span className="text-right font-semibold tabular-nums">{pct(t.detected_medium)}</span>
                    <span className="text-label-2">High</span><Bar value={t.detected_high * 100} color={`color-mix(in srgb, ${pal.c[m.hue]} 50%, transparent)`} height={8} delay={0.25 + i * 0.1} />
                    <span className="text-right font-semibold tabular-nums">{pct(t.detected_high)}</span>
                  </div>
                </div>
              )
            })}
          </div>
          <p className="mt-4 text-[12px] text-label-3">Careless behaviour is scored lower on purpose: it calls for coaching, not incident response.</p>
        </Glass>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {g && (
          <Glass delay={0.15}>
            <SectionTitle icon={ShieldCheck} hue="green">Baseline guard</SectionTitle>
            <p className="text-[13px] leading-relaxed text-label-2">
              An insider who ramps up slowly teaches a rolling baseline to accept the new behaviour. The frozen reference baseline stops that.
            </p>
            <div className="mt-5 space-y-4">
              {([['With guard', g.baseline_signal_with_guard, 'green'], ['Rolling only', g.baseline_signal_without_guard, 'gray']] as const).map(([l, v, h], i) => (
                <div key={l}>
                  <div className="mb-1.5 flex justify-between text-[14px]"><span className="font-medium">{l}</span><span className="font-bold tabular-nums">{v.toFixed(1)}</span></div>
                  <Bar value={v} hue={h} height={10} delay={0.3 + i * 0.15} />
                </div>
              ))}
            </div>
            <p className="mt-4 text-[12px] leading-relaxed text-label-3">
              Average baseline signal on {g.insider_days} insider days. Detection at Medium+ is {pct(g.detected_medium_with_guard, 1)} with the guard
              and {pct(g.detected_medium_without_guard, 1)} without.
            </p>
          </Glass>
        )}

        <Glass delay={0.2}>
          <SectionTitle icon={Grid3x3} hue="indigo">Diagnosis confusion matrix</SectionTitle>
          <table className="w-full text-center text-[12px]">
            <thead>
              <tr className="text-label-3"><th className="p-1 text-left font-medium">Truth ↓</th>
                {[...types, 'none'].map(t => <th key={t} className="p-1 font-medium">{t === 'none' ? 'None' : THREAT[t as ThreatType].short}</th>)}</tr>
            </thead>
            <tbody>
              {types.map((t, r) => (
                <tr key={t}>
                  <td className="p-1 text-left font-semibold" style={{ color: pal.ink[THREAT[t].hue] }}>{THREAT[t].short}</td>
                  {[...types, 'none'].map((p, c) => {
                    const v = e.user_level.diagnosis_confusion[t]?.[p] ?? 0
                    const hue = p === t ? 'green' : 'red'
                    return (
                      <td key={p} className="p-1">
                        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3 + (r * 4 + c) * 0.03 }}
                          className="rounded-[10px] py-2.5 text-[15px] font-bold tabular-nums"
                          style={v ? { background: `color-mix(in srgb, ${pal.c[hue]} 20%, transparent)`, color: pal.ink[hue] } : { background: pal.track, color: pal.label3 }}>
                          {v}
                        </motion.div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[12px] leading-relaxed text-label-3">
            Per person: precision {pct(e.user_level.at_medium.precision)} and recall {pct(e.user_level.at_medium.recall)} at Medium+ across{' '}
            {e.user_level.threat_users} threat users of {e.user_level.total_users}.
            {e.user_level.benign_traveller && <> The harmless business traveller scored {e.user_level.benign_traveller.score} ({e.user_level.benign_traveller.band}).</>}
          </p>
        </Glass>

        <Glass delay={0.25}>
          <SectionTitle icon={Scale} hue="teal">Fairness: false alarms by group</SectionTitle>
          <p className="mb-4 text-[12px] leading-relaxed text-label-3">
            Share of normal user-days that wrongly reach Medium+. Night-shift staff must not be penalised for their hours.
          </p>
          <div className="space-y-2.5">
            {[...e.fairness.by_shift.map(x => ({ ...x, group: `${x.group[0].toUpperCase()}${x.group.slice(1)} shift` })), ...e.fairness.by_department].map((x, i) => (
              <div key={x.group} className="grid grid-cols-[110px_1fr_44px] items-center gap-3 text-[12px]">
                <span className="truncate text-label-2">{x.group}</span>
                <Bar value={x.fpr_medium * 100} max={5} hue={x.fpr_medium > 0.02 ? 'orange' : 'green'} delay={0.3 + i * 0.04} />
                <span className="text-right font-semibold tabular-nums">{pct(x.fpr_medium, 1)}</span>
              </div>
            ))}
          </div>
        </Glass>
      </div>
    </Page>
  )
}
