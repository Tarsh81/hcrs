import {
  KeyRound, ShieldCheck, TriangleAlert, VenetianMask, type LucideIcon,
} from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Band, ThreatType } from './api'

/* ------------------------------------------------------------------ palette
   Apple system colours. `ink` = higher-contrast shade for text on light glass. */
const LIGHT = {
  label: '#1d1d1f', label2: 'rgba(60,60,67,0.68)', label3: 'rgba(60,60,67,0.46)',
  grid: 'rgba(60,60,67,0.10)', track: 'rgba(120,120,128,0.16)',
  tooltipBg: 'rgba(255,255,255,0.86)', tooltipBorder: 'rgba(0,0,0,0.06)',
  c: {
    blue: '#007aff', green: '#34c759', orange: '#ff9500', red: '#ff3b30', yellow: '#ffcc00',
    indigo: '#5856d6', purple: '#af52de', teal: '#30b0c7', pink: '#ff2d55', mint: '#00c7be', gray: '#8e8e93',
  },
  ink: {
    blue: '#0062cc', green: '#248a3d', orange: '#c93400', red: '#d70015', yellow: '#a05a00',
    indigo: '#3634a3', purple: '#8944ab', teal: '#007a8f', pink: '#d30f45', mint: '#0c817b', gray: '#6c6c70',
  },
}
const DARK: typeof LIGHT = {
  label: '#ffffff', label2: 'rgba(235,235,245,0.60)', label3: 'rgba(235,235,245,0.38)',
  grid: 'rgba(84,84,88,0.35)', track: 'rgba(118,118,128,0.24)',
  tooltipBg: 'rgba(44,44,46,0.94)', tooltipBorder: 'rgba(255,255,255,0.08)',
  c: {
    blue: '#0a84ff', green: '#30d158', orange: '#ff9f0a', red: '#ff453a', yellow: '#ffd60a',
    indigo: '#5e5ce6', purple: '#bf5af2', teal: '#40c8e0', pink: '#ff375f', mint: '#63e6e2', gray: '#98989d',
  },
  ink: {
    blue: '#409cff', green: '#30d158', orange: '#ff9f0a', red: '#ff6961', yellow: '#ffd60a',
    indigo: '#7d7aff', purple: '#da8fff', teal: '#5de6ff', pink: '#ff6482', mint: '#66d4cf', gray: '#aeaeb2',
  },
}
export type Palette = typeof LIGHT
export type Hue = keyof Palette['c']

/* ------------------------------------------------------------------ semantics */
export const BAND_HUE: Record<Band, Hue> = { Low: 'green', Medium: 'orange', High: 'red' }

export const bandFor = (score: number): Band => {
  const s = Math.floor(score + 0.5)
  return s >= 60 ? 'High' : s >= 30 ? 'Medium' : 'Low'
}

export const THREAT: Record<ThreatType, { label: string; short: string; hue: Hue; icon: LucideIcon; blurb: string; response: string }> = {
  compromised: {
    label: 'Compromised account', short: 'Compromised', hue: 'teal', icon: KeyRound,
    blurb: 'Someone else is using the account', response: 'Reset credentials, revoke sessions',
  },
  insider: {
    label: 'Insider exfiltration', short: 'Insider', hue: 'purple', icon: VenetianMask,
    blurb: 'The owner may be moving data out', response: 'Escalate to security lead and HR',
  },
  careless: {
    label: 'Careless behaviour', short: 'Careless', hue: 'yellow', icon: TriangleAlert,
    blurb: 'Risky habits, not malice', response: 'Targeted micro-training',
  },
}
export const NO_THREAT = { label: 'No threat pattern', short: 'None', hue: 'gray' as Hue, icon: ShieldCheck }

export const COMPONENT_HUE: Record<string, Hue> = { rules: 'blue', baseline: 'indigo', anomaly: 'pink' }

export const QUADRANT_HUE: Record<string, Hue> = {
  'Act now': 'red', Investigate: 'orange', 'Watch closely': 'blue', Routine: 'green',
}

export const SENSITIVITY_HUE: Hue[] = ['gray', 'gray', 'teal', 'green', 'orange', 'red']

/* ------------------------------------------------------------------ provider */
export type ThemeMode = 'system' | 'light' | 'dark'
interface ThemeCtx { mode: ThemeMode; resolved: 'light' | 'dark'; setMode: (m: ThemeMode) => void; pal: Palette }
const Ctx = createContext<ThemeCtx>({ mode: 'system', resolved: 'light', setMode: () => {}, pal: LIGHT })

const systemDark = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => (localStorage.getItem('hcrs-theme') as ThemeMode) || 'system')
  const [sysDark, setSysDark] = useState(systemDark)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => setSysDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const resolved = mode === 'system' ? (sysDark ? 'dark' : 'light') : mode
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#000000' : '#f2f2f7')
  }, [resolved])

  const value = useMemo(() => ({
    mode, resolved, pal: resolved === 'dark' ? DARK : LIGHT,
    setMode: (m: ThemeMode) => { localStorage.setItem('hcrs-theme', m); setModeState(m) },
  }), [mode, resolved])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useTheme = () => useContext(Ctx)

/** Shared Recharts styling that follows the current theme. */
export function useChart() {
  const { pal } = useTheme()
  return {
    pal,
    tick: { fill: pal.label3, fontSize: 11 },
    grid: pal.grid,
    tooltip: {
      contentStyle: {
        background: pal.tooltipBg, border: `0.5px solid ${pal.tooltipBorder}`, borderRadius: 14,
        fontSize: 12, backdropFilter: 'blur(20px)', boxShadow: '0 10px 30px -10px rgba(0,0,0,0.25)', color: pal.label,
      },
      labelStyle: { color: pal.label2, fontWeight: 600 },
      itemStyle: { color: pal.label },
      cursor: { fill: pal.track },
    },
  }
}
