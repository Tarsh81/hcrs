import { motion, useReducedMotion } from 'framer-motion'
import { useCountUp } from '../lib/hooks'
import { BAND_HUE, COMPONENT_HUE, bandFor, useTheme } from '../lib/theme'

interface Component { key: string; raw: number }

/**
 * Activity-ring style score. The outer ring is the HCRS score coloured by band.
 * Optional inner rings show the raw rule / baseline / anomaly signals.
 */
export function RiskRings({ score, components, size = 200, label = 'Risk score', showBand = true }: {
  score: number; components?: Component[]; size?: number; label?: string; showBand?: boolean
}) {
  const { pal } = useTheme()
  const reduce = useReducedMotion()
  const shown = useCountUp(score, 1.3, 0)
  const band = bandFor(score)
  const outer = pal.c[BAND_HUE[band]]
  const n = components?.length ?? 0
  // thinner rings when the component rings are shown, so the centre keeps a clear hole for the number
  const stroke = size * (n ? 0.052 : 0.1)
  const gap = stroke * (n ? 0.38 : 0.22)
  const holeR = size / 2 - (n + 1) * stroke - n * gap
  const numberSize = Math.min(size * 0.27, holeR * 0.78)
  const showLabel = showBand && holeR > 34
  const rings = [
    { key: 'score', value: score, color: outer },
    ...(components ?? []).map(c => ({ key: c.key, value: c.raw, color: pal.c[COMPONENT_HUE[c.key] ?? 'blue'] })),
  ]

  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}
      role="img" aria-label={`${label}: ${Math.round(score)} of 100, ${band} risk`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {rings.map((r, i) => {
          const radius = size / 2 - stroke / 2 - i * (stroke + gap)
          const circ = 2 * Math.PI * radius
          const pct = Math.max(0.004, Math.min(1, r.value / 100))
          return (
            <g key={r.key}>
              <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={r.color} strokeOpacity={0.18} strokeWidth={stroke} />
              <motion.circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={r.color} strokeWidth={stroke}
                strokeLinecap="round" strokeDasharray={circ}
                initial={{ strokeDashoffset: circ }} animate={{ strokeDashoffset: circ * (1 - pct) }}
                transition={{ duration: reduce ? 0 : 1.3, delay: reduce ? 0 : i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                style={{ filter: i === 0 ? `drop-shadow(0 0 ${size * 0.03}px color-mix(in srgb, ${r.color} 55%, transparent))` : undefined }} />
            </g>
          )
        })}
      </svg>
      <div className="absolute text-center">
        <div className="font-display font-bold leading-none tracking-[-0.04em] tabular-nums"
          style={{ fontSize: numberSize, color: pal.label }}>
          {shown}
        </div>
        {showLabel && (
          <div className="mt-1 font-semibold" style={{ fontSize: Math.max(10, Math.min(size * 0.06, holeR * 0.22)), color: pal.ink[BAND_HUE[band]] }}>
            {band} risk
          </div>
        )}
      </div>
    </div>
  )
}

export function RingLegend({ components }: { components: { key: string; label: string; raw: number }[] }) {
  const { pal } = useTheme()
  return (
    <ul className="space-y-1.5">
      {components.map(c => (
        <li key={c.key} className="flex items-center gap-2 text-[13px]">
          <span className="size-2.5 rounded-full" style={{ background: pal.c[COMPONENT_HUE[c.key]] }} />
          <span className="text-label-2">{c.label}</span>
          <span className="ml-auto font-semibold tabular-nums">{Math.round(c.raw)}</span>
        </li>
      ))}
    </ul>
  )
}
