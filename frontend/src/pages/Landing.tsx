import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion'
import {
  ArrowRight, Bot, Brain, ChevronRight, CircleCheck, Crosshair, EyeOff, FlaskConical, GitBranch, KeyRound, ListChecks,
  Network, ScanSearch, ShieldCheck, Smartphone, Sparkles, TriangleAlert, VenetianMask,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ThemeSwitch } from '../components/Layout'
import { Logo } from '../components/Logo'
import { RiskRings } from '../components/RiskRings'
import { IconSquare, Tint, ease } from '../components/ui'
import { Wallpaper } from '../components/Wallpaper'
import { useTheme, type Hue } from '../lib/theme'

const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.7, ease },
}

/* ------------------------------------------------------------------ hero visual */
function HeroStack() {
  const reduce = useReducedMotion()
  const { pal } = useTheme()
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const rx = useSpring(useTransform(my, [-1, 1], [8, -8]), { stiffness: 120, damping: 18 })
  const ry = useSpring(useTransform(mx, [-1, 1], [-10, 10]), { stiffness: 120, damping: 18 })

  return (
    <div className="relative mx-auto h-[460px] w-full max-w-[560px] [perspective:1400px]"
      onMouseMove={e => {
        if (reduce) return
        const r = e.currentTarget.getBoundingClientRect()
        mx.set(((e.clientX - r.left) / r.width) * 2 - 1); my.set(((e.clientY - r.top) / r.height) * 2 - 1)
      }}
      onMouseLeave={() => { mx.set(0); my.set(0) }}>
      <motion.div className="relative size-full [transform-style:preserve-3d]" style={{ rotateX: rx, rotateY: ry }}>
        {/* score card */}
        <motion.div className="glass-strong absolute left-[6%] top-[8%] w-[58%] rounded-[28px] p-5 [transform:translateZ(40px)]"
          initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.8, ease }}>
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-label-2">Employee 1017</span>
            <Tint hue="red">High</Tint>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <RiskRings score={83} size={128} showBand={false}
              components={[{ key: 'rules', raw: 100 }, { key: 'baseline', raw: 95 }, { key: 'anomaly', raw: 72 }]} />
            <div className="space-y-1.5 text-[12px]">
              {[['Rules', 'blue'], ['Baseline', 'indigo'], ['Anomaly', 'pink']].map(([l, h]) => (
                <div key={l} className="flex items-center gap-2 text-label-2">
                  <span className="size-2 rounded-full" style={{ background: pal.c[h as Hue] }} />{l}
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* diagnosis card */}
        <motion.div className="glass-strong absolute right-[2%] top-[34%] w-[52%] rounded-[24px] p-4 [transform:translateZ(80px)]"
          initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.45, duration: 0.8, ease }}>
          <div className="flex items-center gap-3">
            <IconSquare icon={VenetianMask} hue="purple" size={36} />
            <div>
              <div className="text-[12px] text-label-3">Diagnosis · 85% confident</div>
              <div className="text-[15px] font-semibold">Insider exfiltration</div>
            </div>
          </div>
          <div className="mt-3 space-y-1.5 text-[12px] text-label-2">
            <div className="flex items-center gap-2"><CircleCheck className="size-3.5 text-purple" /> Escalate to security lead + HR</div>
            <div className="flex items-center gap-2"><CircleCheck className="size-3.5 text-purple" /> Review USB and DLP logs</div>
          </div>
        </motion.div>

        {/* notification */}
        <motion.div className="glass-strong absolute bottom-[10%] left-[0%] w-[64%] rounded-[22px] p-3.5 [transform:translateZ(120px)]"
          initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65, duration: 0.8, ease }}>
          <div className="flex items-start gap-3">
            <IconSquare icon={Bot} hue="yellow" size={34} />
            <div className="min-w-0 text-[13px]">
              <div className="flex justify-between gap-2"><b>Shadow-AI paste</b><span className="text-label-3">now</span></div>
              <div className="truncate text-label-2">Customer records pasted into an unapproved AI tool</div>
            </div>
          </div>
        </motion.div>

        {/* impact chip */}
        <motion.div className="glass-strong absolute bottom-[26%] right-[8%] rounded-[18px] px-4 py-3 [transform:translateZ(60px)]"
          initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.85, duration: 0.6, ease }}>
          <div className="text-[11px] text-label-3">Blast radius</div>
          <div className="flex items-baseline gap-1"><span className="text-[26px] font-bold tracking-tight">94</span><span className="text-[12px] text-label-3">impact</span></div>
        </motion.div>
      </motion.div>
    </div>
  )
}

/* ------------------------------------------------------------------ bento tile */
function Tile({ className, hue, icon, title, children, kicker }: {
  className?: string; hue: Hue; icon: typeof Bot; title: string; children: ReactNode; kicker?: string
}) {
  return (
    <motion.div {...reveal} whileHover={{ y: -4 }} className={`glass flex flex-col rounded-[28px] p-6 md:p-7 ${className ?? ''}`}>
      <IconSquare icon={icon} hue={hue} size={40} />
      {kicker && <div className="mt-5 text-[13px] font-semibold" style={{ color: `var(--${hue}-ink, var(--${hue}))` }}>{kicker}</div>}
      <h3 className={`${kicker ? 'mt-1' : 'mt-5'} text-[22px] font-bold leading-tight tracking-[-0.02em]`}>{title}</h3>
      <div className="mt-2 text-[15px] leading-relaxed text-label-2">{children}</div>
    </motion.div>
  )
}

const PIPELINE = [
  { icon: ScanSearch, hue: 'gray', label: 'Activity', sub: 'sign-ins, files, email, AI tools' },
  { icon: ListChecks, hue: 'blue', label: 'Rules', sub: '18 reason codes · 55%' },
  { icon: GitBranch, hue: 'indigo', label: 'Baseline', sub: 'personal + frozen · 25%' },
  { icon: Brain, hue: 'pink', label: 'Anomaly', sub: 'Isolation Forest · 20%' },
  { icon: Crosshair, hue: 'purple', label: 'Diagnose', sub: 'type + blast radius' },
  { icon: ShieldCheck, hue: 'green', label: 'Review', sub: 'explain · contest · act' },
] as const

export function Landing() {
  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <Wallpaper />

      <nav className="glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <Logo />
          <div className="flex items-center gap-5 text-[13px]">
            <a href="#features" className="hidden text-label-2 hover:text-label sm:block">Features</a>
            <a href="#how" className="hidden text-label-2 hover:text-label sm:block">How it works</a>
            <div className="hidden w-[118px] md:block"><ThemeSwitch size="sm" /></div>
            <Link to="/app" className="rounded-full bg-accent px-3.5 py-1.5 font-semibold text-white">Open app</Link>
          </div>
        </div>
      </nav>

      {/* ------------------------------------------------------------ hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-6 px-5 pb-16 pt-14 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
        <div className="text-center lg:text-left">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <Tint hue="blue" className="!text-[13px]"><Sparkles className="size-3.5" /> Behavioural risk scoring, reimagined</Tint>
          </motion.div>
          <motion.h1 className="title-hero mt-5 text-[44px] leading-[1.02] sm:text-[60px] lg:text-[68px]"
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.05, ease }}>
            Not just how risky.<br /><span className="gradient-text">What kind. How much damage.</span>
          </motion.h1>
          <motion.p className="mx-auto mt-6 max-w-xl text-[19px] leading-relaxed text-label-2 lg:mx-0"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15, ease }}>
            HCRS turns everyday activity into an explainable 0–100 score. It then tells the analyst what kind of threat it is,
            how far the damage could spread, and exactly what to do next.
          </motion.p>
          <motion.div className="mt-8 flex flex-wrap items-center justify-center gap-4 lg:justify-start"
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.25, ease }}>
            <Link to="/app" className="group inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[16px] font-semibold text-white shadow-[0_10px_30px_-10px] shadow-accent">
              Open the dashboard <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
            <Link to="/app/lab" className="inline-flex items-center gap-1 text-[16px] font-semibold text-accent-ink hover:underline">
              Try a live attack <ChevronRight className="size-4" />
            </Link>
          </motion.div>
        </div>
        <HeroStack />
      </section>

      {/* ------------------------------------------------------------ bento */}
      <section id="features" className="mx-auto max-w-6xl px-5 pb-24">
        <motion.h2 {...reveal} className="title-hero text-center text-[36px] leading-tight sm:text-[48px]">
          Three questions.<br /><span className="text-label-3">One explainable answer.</span>
        </motion.h2>
        <div className="mt-12 grid gap-4 md:grid-cols-6">
          <Tile className="md:col-span-3" hue="purple" icon={Crosshair} kicker="New" title="What kind of threat is it?">
            Every alert is diagnosed as a compromised account, an insider moving data out, or a careless user.
            Each comes with its own response playbook.
            <div className="mt-5 flex flex-wrap gap-2">
              <Tint hue="teal"><KeyRound className="size-3.5" />Compromised</Tint>
              <Tint hue="purple"><VenetianMask className="size-3.5" />Insider</Tint>
              <Tint hue="yellow"><TriangleAlert className="size-3.5" />Careless</Tint>
            </div>
          </Tile>
          <Tile className="md:col-span-3" hue="red" icon={Network} kicker="New" title="How much damage could it do?">
            Behaviour risk meets blast radius (privilege, data sensitivity and lateral reach), so a risky administrator
            always outranks a risky intern.
          </Tile>
          <Tile className="md:col-span-2" hue="yellow" icon={Bot} kicker="New" title="Built for the AI era">
            Shadow-AI use, sensitive pastes into chatbots, MFA-fatigue approvals and deepfake calls are first-class signals.
          </Tile>
          <Tile className="md:col-span-2" hue="indigo" icon={GitBranch} title="Hard to fool">
            A frozen reference baseline stops a slow insider from training the system to accept their behaviour.
          </Tile>
          <Tile className="md:col-span-2" hue="green" icon={EyeOff} title="Private by design">
            Pseudonyms by default, audited identity reveal, and an employee self-view that coaches instead of accuses.
          </Tile>
          <Tile className="md:col-span-4" hue="pink" icon={FlaskConical} title="See it react, live">
            Inject an account takeover, an MFA-fatigue attack or a harmless business trip into any employee's day and
            watch rules, baseline, anomaly model and diagnosis respond in under a second.
          </Tile>
          <Tile className="md:col-span-2" hue="blue" icon={Smartphone} title="Everywhere">
            Light and dark appearance, phone-ready layouts, full keyboard support and reduced-motion support.
          </Tile>
        </div>
      </section>

      {/* ------------------------------------------------------------ pipeline */}
      <section id="how" className="mx-auto max-w-6xl px-5 pb-24">
        <motion.h2 {...reveal} className="title-hero text-center text-[36px] sm:text-[48px]">How it works.</motion.h2>
        <motion.p {...reveal} className="mx-auto mt-3 max-w-xl text-center text-[17px] text-label-2">
          Every number on screen can be traced back to the evidence that produced it.
        </motion.p>
        <div className="mt-12 grid grid-cols-2 gap-3 md:grid-cols-6">
          {PIPELINE.map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ delay: i * 0.08, duration: 0.6, ease }} className="glass relative rounded-[22px] p-4 text-center">
              <IconSquare icon={s.icon} hue={s.hue as Hue} size={40} className="mx-auto" />
              <div className="mt-3 text-[15px] font-semibold">{s.label}</div>
              <div className="mt-0.5 text-[12px] text-label-3">{s.sub}</div>
              <span className="absolute left-3 top-3 text-[11px] font-semibold text-label-3">{i + 1}</span>
            </motion.div>
          ))}
        </div>
        <motion.div {...reveal} className="mt-14 text-center">
          <Link to="/app" className="inline-flex h-12 items-center gap-2 rounded-full bg-accent px-7 text-[16px] font-semibold text-white">
            Open the dashboard <ArrowRight className="size-4" />
          </Link>
        </motion.div>
      </section>

      <footer className="border-t border-separator px-5 py-10 text-center text-[13px] text-label-3">
        <p className="font-semibold text-label-2">Major Project · B.Tech CSE (Cyber Security) · UPES, Dehradun</p>
        <p className="mt-1">Tarshit Yadav · Manya Arora · Suhani Saini · Arpit Dwivedi</p>
        <p className="mt-3 text-[12px]">Academic prototype on simulated data. Scores support human review and are not proof of intent.</p>
      </footer>
    </div>
  )
}
