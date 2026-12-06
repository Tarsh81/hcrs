import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BellRing, Ellipsis, FlaskConical, Gauge, LayoutGrid, Monitor, Moon, Network, ScatterChart, ShieldHalf, Smile, Sun,
  Users, type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { Summary } from '../lib/api'
import { useApi } from '../lib/hooks'
import { useTheme, type Hue, type ThemeMode } from '../lib/theme'
import { Logo } from './Logo'
import { IconSquare, Segmented, spring } from './ui'
import { Wallpaper } from './Wallpaper'

interface NavItem { to: string; label: string; icon: LucideIcon; hue: Hue; end?: boolean; badge?: string }

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Monitor', items: [
      { to: '/app', label: 'Overview', icon: LayoutGrid, hue: 'blue', end: true },
      { to: '/app/alerts', label: 'Alerts', icon: BellRing, hue: 'red' },
      { to: '/app/people', label: 'People', icon: Users, hue: 'indigo' },
    ],
  },
  {
    section: 'Analyse', items: [
      { to: '/app/matrix', label: 'Risk Matrix', icon: ScatterChart, hue: 'orange' },
      { to: '/app/blast-radius', label: 'Blast Radius', icon: Network, hue: 'teal' },
      { to: '/app/lab', label: 'Scenario Lab', icon: FlaskConical, hue: 'pink', badge: 'Live' },
      { to: '/app/evaluation', label: 'Evaluation', icon: Gauge, hue: 'green' },
    ],
  },
  {
    section: 'People first', items: [
      { to: '/app/me', label: 'Employee View', icon: Smile, hue: 'yellow' },
      { to: '/app/privacy', label: 'Privacy & Ethics', icon: ShieldHalf, hue: 'purple' },
    ],
  },
]
const ALL = NAV.flatMap(s => s.items)
const TABS = ['/app', '/app/alerts', '/app/lab', '/app/matrix']

export function ThemeSwitch({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const { mode, setMode } = useTheme()
  return (
    <Segmented<ThemeMode> size={size} value={mode} onChange={setMode} className="w-full [&>button]:flex-1"
      options={[
        { value: 'light', label: <><Sun className="size-3.5" /><span className="sr-only">Light</span></> },
        { value: 'system', label: <><Monitor className="size-3.5" /><span className="sr-only">Automatic</span></> },
        { value: 'dark', label: <><Moon className="size-3.5" /><span className="sr-only">Dark</span></> },
      ]} />
  )
}

export function Layout() {
  const location = useLocation()
  const [more, setMore] = useState(false)
  const { data: summary } = useApi<Summary>('/api/summary')
  const current = ALL.find(i => (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to)))
  // investigations belong under Alerts; anything else outside the four tabs lights up "More"
  const activeTab = location.pathname.startsWith('/app/users') ? '/app/alerts'
    : TABS.find(t => (t === '/app' ? location.pathname === t : location.pathname.startsWith(t))) ?? 'more'

  return (
    <div className="flex min-h-screen">
      <Wallpaper />

      {/* ------------------------------------------------ desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 p-3 lg:block">
        <div className="liquid glass flex h-full flex-col rounded-[28px_24px_26px_25px] p-3">
          <Link to="/" className="mb-5 px-2 pt-2" aria-label="HCRS home"><Logo /></Link>
          <nav className="flex-1 space-y-4 overflow-y-auto" aria-label="Main">
            {NAV.map(s => (
              <div key={s.section}>
                <div className="caption mb-1 px-3">{s.section}</div>
                {s.items.map(item => <SideLink key={item.to} item={item} />)}
              </div>
            ))}
          </nav>
          <div className="mt-3 space-y-3 border-t border-separator pt-3">
            <ThemeSwitch size="sm" />
            <div className="flex items-center gap-2 px-1 text-[12px] text-label-3">
              <span className="relative flex size-2">
                <span className="breathe absolute inline-flex size-full rounded-full bg-green/60" />
                <span className="relative inline-flex size-2 rounded-full bg-green" />
              </span>
              <span className="truncate">{summary ? `${summary.employees} employees · ${summary.today}` : 'Connecting…'}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* ------------------------------------------------ mobile top bar */}
        <header className="glass sticky top-0 z-30 flex items-center justify-between rounded-none border-x-0 border-t-0 px-4 py-2.5 lg:hidden">
          <Link to="/" aria-label="HCRS home"><Logo compact /></Link>
          <span className="text-[15px] font-semibold">{current?.label ?? 'HCRS'}</span>
          <span className="w-[30px]" />
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 pb-28 pt-5 md:px-7 md:pt-7 lg:pb-10">
          <AnimatePresence mode="wait">
            <motion.div key={location.pathname} initial={{ opacity: 0, y: 6, filter: 'blur(3px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, filter: 'blur(2px)' }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
          <p className="mt-10 text-center text-[12px] text-label-3">
            HCRS is an academic prototype running on simulated data. A score is a prompt for human review, never proof of intent.
          </p>
        </main>
      </div>

      {/* ------------------------------------------------ mobile tab bar: a segmented control */}
      <nav className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 lg:hidden" aria-label="Tabs">
        <div className="liquid glass-strong relative flex items-stretch rounded-full p-1">
          {TABS.map(to => {
            const item = ALL.find(i => i.to === to)!
            const active = activeTab === to
            return (
              <NavLink key={to} to={to} end={item.end} aria-current={active ? 'page' : undefined}
                className={clsx('relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[10px] font-semibold transition-colors',
                  active ? 'text-accent-ink' : 'text-label-2')}>
                {active && <TabPill />}
                <motion.span key={String(active)} className="relative" initial={active ? { scale: 0.7, y: 2 } : false}
                  animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
                  <item.icon className="size-[21px]" strokeWidth={active ? 2.3 : 1.9} />
                </motion.span>
                <span className="relative">{item.label.split(' ')[0]}</span>
              </NavLink>
            )
          })}
          <button onClick={() => setMore(true)} aria-haspopup="dialog"
            className={clsx('relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[10px] font-semibold transition-colors',
              activeTab === 'more' ? 'text-accent-ink' : 'text-label-2')}>
            {activeTab === 'more' && <TabPill />}
            <Ellipsis className="relative size-[21px]" strokeWidth={activeTab === 'more' ? 2.3 : 1.9} />
            <span className="relative">More</span>
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {more && (
          <motion.div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] lg:hidden" initial={{ opacity: 0 }}
            animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)}>
            <motion.div className="liquid glass-strong absolute inset-x-2 bottom-2 rounded-[28px] p-3" onClick={e => e.stopPropagation()}
              initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} transition={spring}>
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-fill" />
              <div className="grid grid-cols-1 gap-0.5">
                {ALL.map(item => (
                  <Link key={item.to} to={item.to} onClick={() => setMore(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[16px] active:bg-fill">
                    <IconSquare icon={item.icon} hue={item.hue} size={30} /> {item.label}
                  </Link>
                ))}
              </div>
              <div className="mt-3 px-1"><ThemeSwitch /></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** The sliding "selected segment" behind the active tab, like an iOS segmented control. */
function TabPill() {
  return (
    <motion.span layoutId="tab-pill" transition={spring} aria-hidden
      className="neu-out-sm absolute inset-0 rounded-full bg-white dark:bg-[#636366]/70" />
  )
}

function SideLink({ item }: { item: NavItem }) {
  return (
    <NavLink to={item.to} end={item.end}
      className={({ isActive }) => clsx('group relative flex items-center gap-2.5 rounded-[12px] px-2.5 py-[7px] text-[14px] font-medium transition-colors',
        isActive ? 'text-label' : 'text-label-2 hover:bg-fill-2 hover:text-label')}>
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span layoutId="side-pill" transition={spring}
              className="absolute inset-0 rounded-[12px] bg-white/80 shadow-[0_1px_3px_rgba(0,0,0,0.08)] dark:bg-white/12" />
          )}
          {/* micro-interaction: the icon tips and lifts a little on hover */}
          <span className="relative transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:-translate-y-px group-hover:-rotate-6 group-hover:scale-110">
            <IconSquare icon={item.icon} hue={item.hue} size={26} />
          </span>
          <span className="relative">{item.label}</span>
          {item.badge && (
            <span className="relative ml-auto flex items-center gap-1 rounded-full bg-red px-1.5 py-[1px] text-[10px] font-bold text-white"><span className="breathe size-1.5 rounded-full bg-white" />{item.badge}</span>
          )}
        </>
      )}
    </NavLink>
  )
}
