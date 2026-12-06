import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight, Bot, Briefcase, Check, ChevronRight, FlaskConical, KeyRound, Moon, MousePointerClick, Play, RotateCcw,
  Smartphone, Target, VenetianMask, type LucideIcon,
} from 'lucide-react'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RiskRings } from '../components/RiskRings'
import { useToast } from '../components/Toast'
import { DiagnosisCard, ReasonsCard } from '../components/UserInsights'
import {
  BandBadge, Button, ErrorBox, Glass, IconSquare, Loading, Page, Picker, SectionTitle, Spinner, ThreatBadge, Tint, type PickerOption,
} from '../components/ui'
import { api, type Scenario, type SimResult, type UserSummary } from '../lib/api'
import { useApi, useDataVersion } from '../lib/hooks'
import { QUADRANT_HUE, useTheme, type Hue } from '../lib/theme'

const ICONS: Record<string, [LucideIcon, Hue]> = {
  compromised: [KeyRound, 'teal'], insider_exfil: [VenetianMask, 'purple'], shadow_ai_leak: [Bot, 'yellow'],
  mfa_fatigue: [Smartphone, 'indigo'], phishing_click: [MousePointerClick, 'pink'], benign_travel: [Briefcase, 'green'],
  late_night_work: [Moon, 'blue'],
}

const STEPS = ['Injecting events', 'Extracting 25 features', 'Evaluating 18 rules', 'Comparing with baseline', 'Scoring with the anomaly model', 'Diagnosing threat type']

function Pipeline() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setStep(s => Math.min(s + 1, STEPS.length - 1)), 190)
    return () => clearInterval(id)
  }, [])
  return (
    <Glass strong className="mx-auto max-w-md">
      <ul className="space-y-2.5">
        {STEPS.map((s, i) => (
          <li key={s} className={clsx('flex items-center gap-3 text-[14px] transition', i > step && 'opacity-35')}>
            <span className="grid size-6 place-items-center">
              {i < step ? (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="grid size-5 place-items-center rounded-full bg-green text-white">
                  <Check className="size-3.5" strokeWidth={3} />
                </motion.span>
              ) : i === step ? <Spinner size={18} /> : <span className="size-2 rounded-full bg-label-3/40" />}
            </span>
            {s}
          </li>
        ))}
      </ul>
    </Glass>
  )
}

/** Continuous slider (snaps to 0.1 only for the value sent). Keeps its own state so dragging
 *  re-renders just this component, not the scenario grid, the dropdown and the rings. */
const IntensitySlider = memo(function IntensitySlider({ onChange }: { onChange: (v: number) => void }) {
  const [v, setV] = useState(1)
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between text-[13px]">
        <label htmlFor="intensity" className="font-medium text-label-2">Intensity</label>
        <span className="font-semibold tabular-nums">{v.toFixed(1)}×</span>
      </div>
      <input id="intensity" type="range" min={0.2} max={1.5} step={0.01} value={v}
        aria-valuetext={`${v.toFixed(1)} times`}
        onChange={e => { const n = Number(e.target.value); setV(n); onChange(Math.round(n * 10) / 10) }}
        className="slider mt-2 w-full touch-none"
        style={{ ['--pct' as string]: `${((v - 0.2) / 1.3) * 100}%` }} />
      <div className="mt-1 flex justify-between text-[11px] text-label-3"><span>Subtle</span><span>Blatant</span></div>
    </div>
  )
})

function ScorePip({ score }: { score: number }) {
  const { pal } = useTheme()
  const hue = score >= 59.5 ? 'red' : score >= 29.5 ? 'orange' : 'green'
  return (
    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
      style={{ color: '#fff', background: pal.c[hue] }}>{Math.round(score)}</span>
  )
}

export function ScenarioLab() {
  const [params] = useSearchParams()
  const { data: users, error, reload } = useApi<UserSummary[]>('/api/users')
  const { data: scenarios } = useApi<Record<string, Scenario>>('/api/scenarios')
  const { bump } = useDataVersion()
  const toast = useToast()
  const { pal } = useTheme()
  const [userId, setUserId] = useState<string>(params.get('user') ?? '')
  const [scenario, setScenario] = useState('compromised')
  const intensity = useRef(1) // the slider owns its own state; the page only reads it when a run starts
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<SimResult | null>(null)
  const [runError, setRunError] = useState<string | null>(null)

  useEffect(() => {
    if (users && !userId) {
      const pick = users.filter(u => u.band === 'Low' && u.privilege >= 4).sort((a, b) => b.impact - a.impact)[0] ?? users[users.length - 1]
      setUserId(pick.user_id)
    }
  }, [users, userId])

  const current = useMemo(() => users?.find(u => u.user_id === userId), [users, userId])
  const targetOptions = useMemo<PickerOption[]>(() => [...(users ?? [])]
    .sort((a, b) => a.department.localeCompare(b.department) || a.pseudonym.localeCompare(b.pseudonym))
    .map(u => ({
      value: u.user_id, label: u.pseudonym, hint: u.role, group: u.department, search: u.user_id,
      right: <ScorePip score={u.score} />,
    })), [users])

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!users || !scenarios) return <Loading />

  const run = async () => {
    setRunning(true); setRunError(null); setResult(null)
    try {
      const [r] = await Promise.all([
        api.post<SimResult>('/api/simulate', { user_id: userId, scenario, intensity: intensity.current }),
        new Promise(res => setTimeout(res, 1300)), // let the pipeline checklist play
      ])
      setResult(r)
      bump()
    } catch (e) {
      setRunError(e instanceof Error ? e.message : String(e))
    } finally { setRunning(false) }
  }

  const reset = async () => {
    await api.post('/api/simulate/reset')
    setResult(null)
    bump()
    toast({ tone: 'done', text: 'All simulations cleared. Back to the original data.' })
  }

  const shown = result ? result.after : current
  const delta = result ? result.after.score - result.before.score : 0

  return (
    <Page eyebrow="Live" title="Scenario Lab" note="pick one, then press run"
      subtitle="Inject a realistic attack, or a harmless situation, into today's activity for any employee. Then watch the whole pipeline react: rules, baseline, anomaly model, diagnosis and priority."
      actions={<Button variant="gray" onClick={reset}><RotateCcw className="size-4" /> Reset simulations</Button>}>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Glass>
          <SectionTitle icon={FlaskConical} hue="pink">Choose a scenario</SectionTitle>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {Object.entries(scenarios).map(([key, s], i) => {
              const [Icon, hue] = ICONS[key] ?? [FlaskConical, 'gray' as Hue]
              const active = key === scenario
              return (
                <motion.button key={key} onClick={() => setScenario(key)} whileTap={{ scale: 0.97 }} whileHover={{ y: -2 }} aria-pressed={active}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i }}
                  className={clsx('relative rounded-[18px] p-3.5 text-left transition',
                    active ? 'neu-in bg-accent/12 ring-2 ring-accent' : 'neu-out-sm bg-fill-2 hover:bg-fill')}>
                  <div className="flex items-center gap-2.5 pr-16">
                    <IconSquare icon={Icon} hue={hue} size={30} />
                    <span className="text-[14px] font-semibold leading-tight">{s.title}</span>
                  </div>
                  <p className="mt-2 text-[12px] leading-snug text-label-2">{s.description}</p>
                  <Tint hue={s.threat ? 'red' : 'green'} className="absolute right-3 top-3 !px-2 !text-[10px] uppercase tracking-wide">
                    {s.threat ? 'Threat' : 'Benign'}
                  </Tint>
                </motion.button>
              )
            })}
          </div>
        </Glass>

        <Glass delay={0.05} className="relative z-20 flex flex-col">
          <SectionTitle icon={Target} hue="blue">Choose a target</SectionTitle>
          <Picker value={userId} onChange={v => { setUserId(v); setResult(null) }} label="Employee" options={targetOptions} />

          <IntensitySlider onChange={v => { intensity.current = v }} />

          {current && shown && (
            <div className="mt-5 flex items-center gap-4 rounded-[18px] bg-fill-2 p-4">
              <RiskRings score={shown.score} size={104} showBand={false} key={`${userId}-${result?.after.score ?? 'b'}`} />
              <div className="min-w-0">
                <div className="text-[16px] font-semibold">{current.pseudonym}</div>
                <div className="truncate text-[12px] text-label-3">{current.role} · privilege {current.privilege}/5</div>
                <div className="mt-2 flex flex-wrap gap-1.5"><BandBadge band={shown.band} /><ThreatBadge type={shown.threat_type} compact /></div>
                <div className="mt-1.5 text-[12px] text-label-3">Impact {Math.round(current.impact)} · {shown.quadrant}</div>
              </div>
            </div>
          )}

          <div className="mt-auto pt-5">
            <Button size="lg" className="w-full" onClick={run} disabled={running || !userId}>
              {running ? <><Spinner size={18} /> Running</> : <><Play className="size-5" fill="currentColor" /> Run scenario</>}
            </Button>
            {runError && <p className="mt-2 text-[12px] text-red-ink">{runError}</p>}
          </div>
        </Glass>
      </div>

      <AnimatePresence mode="wait">
        {running && (
          <motion.div key="pipe" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }}>
            <Pipeline />
          </motion.div>
        )}

        {result && !running && (
          <motion.div key="result" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <Glass strong className="relative overflow-hidden !p-6">
              <div className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full blur-3xl"
                style={{ background: delta > 1 ? pal.c.red : pal.c.green, opacity: 0.18 }} />
              <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
                <div className="flex flex-col items-center">
                  <div className="caption mb-3">Before</div>
                  <RiskRings score={result.before.score} size={170} />
                  <div className="mt-3"><ThreatBadge type={result.before.threat_type} compact /></div>
                </div>
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.6, type: 'spring' }}
                  className="mx-auto flex flex-col items-center text-center">
                  <span className="grid size-12 place-items-center rounded-full bg-fill"><ArrowRight className="size-6 text-accent-ink" /></span>
                  <div className="mt-3 text-[40px] font-bold leading-none tracking-tight tabular-nums" style={{ color: delta > 1 ? pal.ink.red : pal.ink.green }}>
                    {delta >= 0 ? '+' : ''}{delta.toFixed(1)}
                  </div>
                  <div className="mt-1 text-[12px] text-label-3">{result.events_added} events injected</div>
                </motion.div>
                <div className="flex flex-col items-center">
                  <div className="caption mb-3">After</div>
                  <RiskRings score={result.after.score} size={170} components={result.detail.breakdown.components} />
                  <div className="mt-3"><ThreatBadge type={result.after.threat_type} status={result.after.threat_status} compact /></div>
                </div>
              </div>
              <div className="relative mt-6 grid gap-3 border-t border-separator pt-4 text-[14px] md:grid-cols-3">
                <div><span className="text-label-3">Priority </span><span className="font-semibold tabular-nums">{result.before.priority} → {result.after.priority}</span></div>
                <div className="flex flex-wrap items-center gap-1.5"><span className="text-label-3">Quadrant</span>
                  <Tint hue={QUADRANT_HUE[result.before.quadrant]}>{result.before.quadrant}</Tint>→<Tint hue={QUADRANT_HUE[result.after.quadrant]}>{result.after.quadrant}</Tint></div>
                <div className="md:text-right">
                  <Link to={`/app/users/${result.user_id}`} className="inline-flex items-center font-semibold text-accent-ink">
                    Open full investigation <ChevronRight className="size-4" />
                  </Link>
                </div>
              </div>
            </Glass>
            <div className="grid gap-4 lg:grid-cols-2">
              <DiagnosisCard diag={result.detail.diagnosis} delay={0.2} />
              <ReasonsCard d={result.detail} delay={0.3} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Page>
  )
}
