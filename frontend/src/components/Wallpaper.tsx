import { motion, useReducedMotion } from 'framer-motion'
import { useTheme } from '../lib/theme'

/** Soft, slowly drifting colour field behind the glass. Glass needs something to blur. */
export function Wallpaper() {
  const { resolved } = useTheme()
  const reduce = useReducedMotion()
  const dark = resolved === 'dark'
  const blobs = dark
    ? [ // iOS dark: near-black with only a faint tint so the grey surfaces read as iOS cards
        { c: '#0a84ff', x: '10%', y: '-14%', s: 620, o: 0.13 },
        { c: '#bf5af2', x: '64%', y: '-10%', s: 560, o: 0.1 },
        { c: '#5e5ce6', x: '40%', y: '72%', s: 600, o: 0.08 },
      ]
    : [
        { c: '#7ab8ff', x: '6%', y: '-12%', s: 640, o: 0.55 },
        { c: '#d6a6ff', x: '60%', y: '-8%', s: 580, o: 0.5 },
        { c: '#ffb3c7', x: '80%', y: '52%', s: 520, o: 0.45 },
        { c: '#a6f0c6', x: '-8%', y: '60%', s: 500, o: 0.4 },
        { c: '#b4b2ff', x: '36%', y: '72%', s: 620, o: 0.42 },
      ]
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-bg" aria-hidden>
      <LiquidFilter />
      {blobs.map((b, i) => (
        <motion.div key={`${resolved}-${i}`} className="absolute rounded-full"
          style={{ left: b.x, top: b.y, width: b.s, height: b.s, background: b.c, opacity: b.o, filter: 'blur(90px)' }}
          animate={reduce ? undefined : { x: [0, 60, -40, 0], y: [0, -40, 50, 0], scale: [1, 1.08, 0.95, 1] }}
          transition={{ duration: 28 + i * 6, repeat: Infinity, ease: 'easeInOut' }} />
      ))}
      <div className="absolute inset-0" style={{
        backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27160%27 height=%27160%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence baseFrequency=%270.9%27 numOctaves=%272%27/%3E%3C/filter%3E%3Crect width=%27100%25%27 height=%27100%25%27 filter=%27url(%23n)%27 opacity=%270.055%27/%3E%3C/svg%3E")',
      }} />
    </div>
  )
}

/** SVG displacement used by `.liquid` surfaces on Chromium: bends the backdrop a little, like thick glass. */
export function LiquidFilter() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <filter id="lg-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.006 0.009" numOctaves="2" seed="7" result="noise" />
        <feGaussianBlur in="noise" stdDeviation="2.5" result="soft" />
        <feDisplacementMap in="SourceGraphic" in2="soft" scale="38" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
