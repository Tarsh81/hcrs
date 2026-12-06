import clsx from 'clsx'
import { AnimatePresence, motion, type HTMLMotionProps } from 'framer-motion'
import { Check, ChevronsUpDown, Search, WifiOff, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Band, ThreatType } from '../lib/api'
import { useCountUp } from '../lib/hooks'
import { BAND_HUE, NO_THREAT, THREAT, useTheme, type Hue } from '../lib/theme'

// calm by default: soft springs that settle without overshoot, slow-out easing for entrances
export const spring = { type: 'spring' as const, stiffness: 240, damping: 30, mass: 0.9 }
export const ease = [0.22, 1, 0.36, 1] as const

export const fadeUp = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease } },
}
export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } }

/* ------------------------------------------------------------------ surfaces */
/* anti-perfect: every panel gets one of a few slightly uneven corner sets, so the grid feels hand-placed */
const RADII = ['22px 26px 23px 25px', '25px 22px 26px 23px', '23px 25px 22px 27px', '26px 23px 25px 22px', '24px 24px 21px 26px']
const TILTS = [-0.6, 0.45, -0.3, 0.55, -0.45]
function hashOf(id: string) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) }

export function Glass({ className, children, delay = 0, strong, hover, tilt, style, ...rest }:
  HTMLMotionProps<'div'> & { children?: ReactNode; delay?: number; strong?: boolean; hover?: boolean; tilt?: boolean }) {
  const h = hashOf(useId())
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay, ease }}
      whileHover={hover ? { y: -3, transition: spring } : undefined}
      className={clsx(strong ? 'glass-strong' : 'glass', 'p-5', tilt && 'tilt', className)}
      style={{ borderRadius: RADII[h % RADII.length], ...(tilt ? { ['--tilt' as string]: `${TILTS[h % TILTS.length]}deg` } : {}), ...style }} {...rest}>
      {children}
    </motion.div>
  )
}

export function IconSquare({ icon: Icon, hue, size = 28, className }: { icon: LucideIcon; hue: Hue; size?: number; className?: string }) {
  const { pal } = useTheme()
  const c = pal.c[hue]
  return (
    <span className={clsx('inline-grid shrink-0 place-items-center text-white', className)}
      style={{
        width: size, height: size, borderRadius: size * 0.28,
        background: `linear-gradient(180deg, color-mix(in srgb, ${c} 82%, white) 0%, ${c} 100%)`,
        boxShadow: `0 1px 2px color-mix(in srgb, ${c} 40%, transparent), inset 0 0.5px 0 rgba(255,255,255,0.4)`,
      }} aria-hidden>
      <Icon style={{ width: size * 0.58, height: size * 0.58 }} strokeWidth={2.2} />
    </span>
  )
}

export function SectionTitle({ icon, hue = 'blue', children, right }: { icon?: LucideIcon; hue?: Hue; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em]">
        {icon && <IconSquare icon={icon} hue={hue} size={24} />}
        {children}
      </h2>
      {right && <div className="text-[13px] text-label-3">{right}</div>}
    </div>
  )
}

/** A slightly wobbly hand-drawn underline that draws itself in once. */
export function Squiggle({ width = 64, hue = 'blue', delay = 0.35 }: { width?: number; hue?: Hue; delay?: number }) {
  const { pal } = useTheme()
  return (
    <svg width={width} height="10" viewBox="0 0 64 10" className="block overflow-visible" aria-hidden>
      <motion.path d="M2 6.5 C 10 2.5, 16 9, 24 5.5 S 37 2, 44 6 S 56 8.5, 62 3.5" fill="none" stroke={pal.c[hue]}
        strokeWidth="2.6" strokeLinecap="round" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 0.9 }}
        transition={{ duration: 1.1, delay, ease: [0.65, 0, 0.35, 1] }} />
    </svg>
  )
}

/** Handwritten margin note: the "anti-perfect" voice of the UI. */
export function Note({ children, className, rotate = -3 }: { children: ReactNode; className?: string; rotate?: number }) {
  return (
    <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.8, ease }}
      className={clsx('note inline-block text-[22px] leading-none', className)} style={{ rotate }}>
      {children}
    </motion.span>
  )
}

export function Page({ title, subtitle, actions, children, eyebrow, note }: {
  title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; eyebrow?: ReactNode; note?: ReactNode
}) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-5">
      <motion.header variants={fadeUp} className="relative z-30 flex flex-wrap items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          {eyebrow && <div className="mb-1 text-[13px] font-semibold text-accent-ink">{eyebrow}</div>}
          <h1 className="title-large">{title}</h1>
          <div className="mt-1 flex items-center gap-3"><Squiggle />{note && <Note>{note}</Note>}</div>
          {subtitle && <div className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-label-2">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </motion.header>
      {children}
    </motion.div>
  )
}

/* ------------------------------------------------------------------ badges */
export function Tint({ hue, children, className, title }: { hue: Hue; children: ReactNode; className?: string; title?: string }) {
  const { pal } = useTheme()
  return (
    <span title={title}
      className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[12px] font-semibold', className)}
      style={{ color: pal.ink[hue], background: `color-mix(in srgb, ${pal.c[hue]} 16%, transparent)` }}>
      {children}
    </span>
  )
}

export function BandBadge({ band, className }: { band: Band; className?: string }) {
  const { pal } = useTheme()
  const hue = BAND_HUE[band]
  return (
    <Tint hue={hue} className={className}>
      <span className="size-[7px] rounded-full" style={{ background: pal.c[hue] }} aria-hidden />
      {band}
    </Tint>
  )
}

export function ThreatBadge({ type, status, compact }: { type: ThreatType | null; status?: string; compact?: boolean }) {
  const meta = type ? THREAT[type] : NO_THREAT
  const Icon = meta.icon
  return (
    <Tint hue={meta.hue} title={type ? THREAT[type].blurb : 'No threat pattern'}>
      <Icon className="size-3.5" strokeWidth={2.3} aria-hidden />
      {compact ? meta.short : meta.label}
      {status === 'mixed' && <span className="opacity-70">· mixed</span>}
    </Tint>
  )
}

/* ------------------------------------------------------------------ data */
export function Stat({ label, value, decimals = 0, suffix, icon, hue = 'blue', hint, delay = 0 }: {
  label: string; value: number; decimals?: number; suffix?: string; icon: LucideIcon; hue?: Hue; hint?: string; delay?: number
}) {
  const v = useCountUp(value, 1.2, decimals)
  return (
    <Glass delay={delay} hover tilt className="flex flex-col justify-between gap-3 !p-4">
      <div className="flex items-center gap-2">
        <IconSquare icon={icon} hue={hue} size={26} />
        <span className="text-[13px] font-medium text-label-2">{label}</span>
      </div>
      <div>
        <div className="font-display text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums">
          {v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
          {suffix && <span className="ml-0.5 text-lg font-semibold text-label-3">{suffix}</span>}
        </div>
        {hint && <div className="mt-1.5 text-[12px] text-label-3">{hint}</div>}
      </div>
    </Glass>
  )
}

export function Sparkline({ values, hue = 'blue', width = 96, height = 30 }: { values: number[]; hue?: Hue; width?: number; height?: number }) {
  const { pal } = useTheme()
  const id = useId()
  if (!values.length) return null
  const c = pal.c[hue]
  const max = Math.max(100, ...values)
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * width, height - (v / max) * (height - 4) - 2])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c} stopOpacity={0.28} /><stop offset="1" stopColor={c} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <motion.path d={d} fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: 'easeOut' }} />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={3} fill={c} stroke="white" strokeWidth={1.5} />
    </svg>
  )
}

export function Bar({ value, max = 100, hue = 'blue', height = 6, delay = 0, color }: {
  value: number; max?: number; hue?: Hue; height?: number; delay?: number; color?: string
}) {
  const { pal } = useTheme()
  return (
    <div className="w-full overflow-hidden rounded-full" style={{ height, background: pal.track }}>
      <motion.div className="h-full rounded-full" style={{ background: color ?? pal.c[hue] }}
        initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }}
        transition={{ duration: 0.9, delay, ease }} />
    </div>
  )
}

/* ------------------------------------------------------------------ controls */
export function Button({ className, variant = 'filled', size = 'md', children, onPointerDown, ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'filled' | 'tinted' | 'gray' | 'destructive' | 'plain'; size?: 'sm' | 'md' | 'lg' }) {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number; d: number }[]>([])
  return (
    <button
      onPointerDown={e => {
        // micro-interaction: a soft ripple from where the finger / cursor pressed
        const r = e.currentTarget.getBoundingClientRect()
        const d = Math.max(r.width, r.height) * 2.2
        const id = performance.now()
        setRipples(rs => [...rs.slice(-2), { id, x: e.clientX - r.left - d / 2, y: e.clientY - r.top - d / 2, d }])
        window.setTimeout(() => setRipples(rs => rs.filter(x => x.id !== id)), 750)
        onPointerDown?.(e)
      }}
      className={clsx(
        'relative isolate inline-flex select-none items-center justify-center gap-1.5 overflow-hidden rounded-full font-semibold',
        'transition-[transform,background,box-shadow,opacity] duration-300 ease-[cubic-bezier(.22,1,.36,1)]',
        'active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' && 'h-8 px-3.5 text-[13px]',
        size === 'md' && 'h-9 px-4 text-[14px]',
        size === 'lg' && 'h-12 px-6 text-[16px]',
        variant === 'filled' && 'bg-accent text-white shadow-[0_6px_18px_-6px] shadow-accent/70 hover:brightness-110 active:shadow-[0_2px_6px_-2px]',
        variant === 'tinted' && 'neu-press bg-accent/15 text-accent-ink hover:bg-accent/20',
        variant === 'gray' && 'neu-press bg-fill text-label hover:bg-fill/80',
        variant === 'destructive' && 'neu-press bg-red/15 text-red-ink hover:bg-red/20',
        variant === 'plain' && 'text-accent-ink hover:opacity-70',
        className,
      )}
      {...rest}>
      {ripples.map(r => <span key={r.id} className="ripple -z-10" style={{ left: r.x, top: r.y, width: r.d, height: r.d, opacity: 0.25 }} />)}
      {children}
    </button>
  )
}

export function Segmented<T extends string>({ options, value, onChange, className, size = 'md' }: {
  options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string; size?: 'sm' | 'md'
}) {
  const id = useId()
  return (
    <div role="tablist" className={clsx('neu-in inline-flex rounded-[12px] bg-fill p-[3px]', className)}>
      {options.map(o => {
        const active = o.value === value
        return (
          <button key={o.value} role="tab" aria-selected={active} onClick={() => onChange(o.value)}
            className={clsx('relative whitespace-nowrap rounded-[9px] font-medium transition-colors duration-300 active:scale-[0.97]',
              size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3.5 py-1.5 text-[13px]',
              active ? 'text-label' : 'text-label-2 hover:text-label')}>
            {active && (
              <motion.span layoutId={`seg-${id}`} transition={spring}
                className="neu-out-sm absolute inset-0 rounded-[9px] bg-white dark:bg-[#636366]" />
            )}
            <span className="relative flex items-center gap-1.5">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function SearchField({ value, onChange, placeholder = 'Search', className }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string
}) {
  return (
    <label className={clsx('relative block', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-label-3" />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="neu-in h-9 w-full rounded-[12px] bg-fill pl-8 pr-3 text-[14px] placeholder:text-label-3 focus:outline-none focus:ring-[3px] focus:ring-accent/30" />
    </label>
  )
}

export function Select({ value, onChange, children, className, label }: {
  value: string; onChange: (v: string) => void; children: ReactNode; className?: string; label: string
}) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} aria-label={label}
      className={clsx('neu-in h-9 rounded-[12px] bg-fill px-3 text-[14px] font-medium focus:outline-none focus:ring-[3px] focus:ring-accent/30', className)}>
      {children}
    </select>
  )
}

export interface PickerOption { value: string; label: string; hint?: string; group?: string; right?: ReactNode; search?: string }

/** Themed dropdown (iOS pull-down menu style): searchable, grouped, keyboard friendly. */
export function Picker({ value, onChange, options, label, className, searchable }: {
  value: string; onChange: (v: string) => void; options: PickerOption[]; label: string; className?: string; searchable?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()
  const current = options.find(o => o.value === value)
  const canSearch = searchable ?? options.length > 10
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? options.filter(o => `${o.label} ${o.hint ?? ''} ${o.group ?? ''} ${o.search ?? ''}`.toLowerCase().includes(t)) : options
  }, [options, q])

  useEffect(() => {
    if (!open) return
    setHi(Math.max(0, filtered.findIndex(o => o.value === value)))
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' }) }, [hi])

  const choose = (v: string) => { onChange(v); setOpen(false); setQ('') }
  const onKey = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(true); return }
    if (!open) return
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(filtered.length - 1, h + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
    else if (e.key === 'Enter' && filtered[hi]) { e.preventDefault(); choose(filtered[hi].value) }
  }

  let lastGroup: string | undefined
  return (
    <div ref={root} className={clsx('relative', className)} onKeyDown={onKey}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-label={label}
        onClick={() => setOpen(o => !o)}
        className="neu-in flex h-11 w-full items-center gap-2 rounded-[14px] bg-fill px-3.5 text-left text-[14px] font-medium transition hover:bg-fill/80 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/30">
        <span className="min-w-0 flex-1 truncate">{current?.label ?? 'Choose…'}
          {current?.hint && <span className="ml-1.5 font-normal text-label-3">{current.hint}</span>}</span>
        {current?.right}
        <ChevronsUpDown className={clsx('size-4 shrink-0 text-label-3 transition-transform duration-500', open && 'rotate-180')} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}
            transition={spring} style={{ transformOrigin: 'top center' }}
            className="liquid glass-strong absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-[18px] shadow-2xl">
            {canSearch && (
              <div className="border-b border-separator p-2">
                <SearchField value={q} onChange={v => { setQ(v); setHi(0) }} placeholder={`Search ${label.toLowerCase()}`} />
              </div>
            )}
            <ul ref={list} id={id} role="listbox" aria-label={label} className="max-h-[320px] overflow-y-auto p-1.5">
              {!filtered.length && <li className="px-3 py-6 text-center text-[13px] text-label-3">No matches</li>}
              {filtered.map((o, i) => {
                const header = o.group && o.group !== lastGroup ? o.group : null
                lastGroup = o.group
                const sel = o.value === value
                return (
                  <li key={o.value} role="presentation">
                    {header && <div className="caption px-2.5 pb-1 pt-2.5">{header}</div>}
                    <div role="option" aria-selected={sel} data-i={i} onMouseEnter={() => setHi(i)} onClick={() => choose(o.value)}
                      className={clsx('flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[14px]',
                        i === hi ? 'bg-accent text-white' : 'text-label')}>
                      <Check className={clsx('size-4 shrink-0', sel ? 'opacity-100' : 'opacity-0')} strokeWidth={2.5} />
                      <span className="min-w-0 flex-1 truncate">{o.label}
                        {o.hint && <span className={clsx('ml-1.5', i === hi ? 'text-white/75' : 'text-label-3')}>{o.hint}</span>}</span>
                      {o.right}
                    </div>
                  </li>
                )
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Sheet({ open, onClose, children, labelledBy }: { open: boolean; onClose: () => void; children: ReactNode; labelledBy: string }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end bg-black/30 p-0 backdrop-blur-[2px] sm:place-items-center sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby={labelledBy}
            className="liquid glass-strong w-full max-w-md rounded-t-[28px] p-6 sm:rounded-[28px]"
            initial={{ y: 60, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={spring} onClick={e => e.stopPropagation()}>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ------------------------------------------------------------------ states */
export function Spinner({ size = 22 }: { size?: number }) {
  return (
    <span className="relative inline-block" style={{ width: size, height: size }} role="status" aria-label="Loading">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className="absolute left-1/2 top-0 h-[30%] w-[9%] rounded-full bg-label-2"
          style={{ transform: `translateX(-50%) rotate(${i * 45}deg)`, transformOrigin: `50% ${size / 2}px`, animation: `fade 0.8s linear ${i * 0.1 - 0.8}s infinite` }} />
      ))}
      <style>{'@keyframes fade{from{opacity:1}to{opacity:.15}}'}</style>
    </span>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-[14px] text-label-3">
      <Spinner /> {label}…
    </div>
  )
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <Glass className="mx-auto mt-16 max-w-md text-center">
      <IconSquare icon={WifiOff} hue="orange" size={44} className="mx-auto" />
      <p className="mt-4 text-[17px] font-semibold">Can't reach the HCRS engine</p>
      <p className="mt-1 text-[14px] text-label-2">{error}</p>
      <p className="mt-2 text-[13px] text-label-3">A free-tier backend can take about 30 seconds to wake up.</p>
      {onRetry && <Button variant="tinted" className="mt-5" onClick={onRetry}>Try again</Button>}
    </Glass>
  )
}

export function Empty({ icon, title, text }: { icon: LucideIcon; title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <IconSquare icon={icon} hue="gray" size={40} />
      <p className="mt-3 font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-xs text-[13px] text-label-3">{text}</p>}
    </div>
  )
}
