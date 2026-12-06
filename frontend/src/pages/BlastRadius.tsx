import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Crosshair, Maximize2, Minus, MousePointerClick, Network, Plus, Server } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph2D from 'react-force-graph-2d'
import { Link } from 'react-router-dom'
import { BandBadge, ErrorBox, Glass, Loading, Page, SearchField, SectionTitle, ThreatBadge } from '../components/ui'
import type { Band, ThreatType } from '../lib/api'
import { useApi } from '../lib/hooks'
import { BAND_HUE, SENSITIVITY_HUE, useTheme } from '../lib/theme'

interface GNode {
  id: string; kind: 'user' | 'system'; label: string; sensitivity?: number; department?: string
  score?: number; band?: Band; impact?: number; threat_type?: ThreatType | null
  x?: number; y?: number
}
interface GLink { source: string | GNode; target: string | GNode; sensitivity: number }

const idOf = (v: string | GNode) => (typeof v === 'string' ? v : v.id)
const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export function BlastRadius() {
  const { data, error, reload } = useApi<{ nodes: GNode[]; links: GLink[] }>('/api/graph')
  const { pal, resolved } = useTheme()
  const [selected, setSelected] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [hover, setHover] = useState<string | null>(null)
  const [wheelHint, setWheelHint] = useState(false)
  const hintTimer = useRef<number | undefined>(undefined)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const box = useRef<HTMLDivElement>(null)
  const t0 = useRef(performance.now())
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fg = useRef<any>(null)
  const fitted = useRef(false)
  const dark = resolved === 'dark'

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [data])

  const graph = useMemo(() => data && ({ nodes: data.nodes.map(n => ({ ...n })), links: data.links.map(l => ({ ...l })) }), [data])

  // blast set: selected user -> their systems -> other users on sensitive (>=4) systems
  const blast = useMemo(() => {
    if (!data || !selected) return null
    const direct = new Set(data.links.filter(l => idOf(l.source) === selected).map(l => idOf(l.target)))
    const sensitive = new Set([...direct].filter(s => (data.nodes.find(n => n.id === s)?.sensitivity ?? 0) >= 4))
    const lateral = new Set(data.links.filter(l => sensitive.has(idOf(l.target)) && idOf(l.source) !== selected).map(l => idOf(l.source)))
    return { direct, sensitive, lateral }
  }, [data, selected])

  useEffect(() => {
    if (data && !selected) {
      // default to the account with the most at stake: risk x impact
      const top = data.nodes.filter(n => n.kind === 'user')
        .sort((a, b) => (b.score ?? 0) * (b.impact ?? 0) - (a.score ?? 0) * (a.impact ?? 0))[0]
      if (top) setSelected(top.id)
    }
  }, [data, selected])

  useEffect(() => {
    const g = fg.current
    if (!g || !graph) return
    g.d3Force('charge')?.strength(-90)
    g.d3Force('link')?.distance(45)
  }, [graph])

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data || !graph) return <Loading label="Mapping access" />

  const sel = data.nodes.find(n => n.id === selected)
  const users = data.nodes.filter(n => n.kind === 'user' && n.label.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  const inBlast = (id: string) => !blast || id === selected || blast.direct.has(id) || blast.lateral.has(id)
  const faint = dark ? 'rgba(235,235,245,0.07)' : 'rgba(60,60,67,0.09)'
  const fainter = dark ? 'rgba(235,235,245,0.03)' : 'rgba(60,60,67,0.035)'

  return (
    <Page title="Blast radius"
      subtitle="Who can reach what. Pick an account to see the systems it touches and the colleagues reachable through shared sensitive systems.">
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        {/* the graph card stays pinned in view while the side column scrolls, so the legend and controls never drift */}
        <div className="xl:sticky xl:top-6 xl:self-start">
        <Glass className="overflow-hidden !p-0">
          <div ref={box} className="relative h-[480px] w-full sm:h-[600px] xl:h-[min(760px,calc(100vh-3rem))]"
            onWheel={e => {
              if (e.ctrlKey || e.metaKey) return
              setWheelHint(true) // plain scrolling moves the page; explain how to zoom instead
              window.clearTimeout(hintTimer.current)
              hintTimer.current = window.setTimeout(() => setWheelHint(false), 1400)
            }}>
            <ForceGraph2D
              ref={fg}
              graphData={graph}
              onEngineStop={() => { if (!fitted.current) { fitted.current = true; fg.current?.zoomToFit(600, 50) } }}
              width={size.w}
              height={size.h}
              backgroundColor="rgba(0,0,0,0)"
              cooldownTicks={120}
              nodeRelSize={4}
              // wheel zooms only with Ctrl / ⌘ so the page keeps scrolling; drag-to-pan and pinch still work
              enableZoomInteraction={(e: MouseEvent) => e.type !== 'wheel' || e.ctrlKey || e.metaKey}
              linkColor={(l: GLink) => {
                const s = idOf(l.source)
                if (hover && (s === hover || idOf(l.target) === hover) && hover !== selected) return alpha(pal.c.blue, 0.6)
                if (!blast) return faint
                if (s === selected) return alpha(pal.c.red, 0.8)
                if (blast.lateral.has(s) && blast.sensitive.has(idOf(l.target))) return alpha(pal.c.orange, 0.5)
                return fainter
              }}
              linkWidth={(l: GLink) => (idOf(l.source) === selected ? 2.2 : hover && (idOf(l.source) === hover || idOf(l.target) === hover) ? 1.4 : 0.6)}
              linkDirectionalParticles={(l: GLink) => (idOf(l.source) === selected ? 3 : 0)}
              linkDirectionalParticleWidth={3}
              linkDirectionalParticleColor={() => pal.c.red}
              onNodeHover={(n: GNode | null) => {
                setHover(n?.id ?? null)
                if (box.current) box.current.style.cursor = n ? 'pointer' : 'grab'
              }}
              onNodeClick={(n: GNode) => {
                if (n.kind === 'user') setSelected(n.id)
                fg.current?.centerAt(n.x, n.y, 600)
              }}
              nodeLabel={(n: GNode) => n.kind === 'user'
                ? `<b>${n.label}</b><br/>${n.department} · risk ${Math.round(n.score ?? 0)} · impact ${Math.round(n.impact ?? 0)}<br/><span style="opacity:.6">Click to trace its blast radius</span>`
                : `<b>${n.label}</b><br/>Sensitivity ${n.sensitivity}/5`}
              // generous, zoom-aware hit areas: the drawn dots are small, so pointer targets are padded
              nodePointerAreaPaint={(n: GNode, color: string, ctx: CanvasRenderingContext2D, scale: number) => {
                const pad = 6 / scale
                ctx.fillStyle = color
                ctx.beginPath()
                if (n.kind === 'system') { const s = 7 + (n.sensitivity ?? 1) * 1.6 + pad * 2; ctx.rect((n.x ?? 0) - s / 2, (n.y ?? 0) - s / 2, s, s) }
                else ctx.arc(n.x ?? 0, n.y ?? 0, 3 + (n.impact ?? 0) / 25 + pad, 0, Math.PI * 2)
                ctx.fill()
              }}
              nodeCanvasObject={(n: GNode, ctx: CanvasRenderingContext2D, scale: number) => {
                const x = n.x ?? 0, y = n.y ?? 0
                const isHover = n.id === hover
                ctx.globalAlpha = inBlast(n.id) || isHover ? 1 : 0.14
                if (n.kind === 'system') {
                  const s = 7 + (n.sensitivity ?? 1) * 1.6
                  ctx.fillStyle = dark ? '#2c2c2e' : '#ffffff'
                  ctx.strokeStyle = pal.c[SENSITIVITY_HUE[n.sensitivity ?? 1]]
                  ctx.lineWidth = isHover ? 3 : 2
                  ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.28); ctx.fill(); ctx.stroke()
                  if (scale > 1.2 || blast?.direct.has(n.id) || isHover) {
                    ctx.font = `600 ${10 / Math.max(scale, 1)}px -apple-system, system-ui, Inter, sans-serif`
                    ctx.fillStyle = pal.label2; ctx.textAlign = 'center'
                    ctx.fillText(n.label, x, y + s / 2 + 9 / Math.max(scale, 1))
                  }
                } else {
                  const r = 3 + (n.impact ?? 0) / 25
                  if (n.id === selected) {
                    const t = ((performance.now() - t0.current) / 1800) % 1
                    ctx.beginPath(); ctx.arc(x, y, r + 4 + t * 24, 0, Math.PI * 2)
                    ctx.strokeStyle = alpha(pal.c.red, 0.6 * (1 - t)); ctx.lineWidth = 2; ctx.stroke()
                  }
                  if (isHover) { // hover halo
                    ctx.beginPath(); ctx.arc(x, y, r + 4 / Math.max(scale, 0.6), 0, Math.PI * 2)
                    ctx.fillStyle = alpha(pal.c.blue, 0.25); ctx.fill()
                  }
                  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2)
                  ctx.fillStyle = blast?.lateral.has(n.id) ? pal.c.orange : pal.c[BAND_HUE[n.band ?? 'Low']]
                  ctx.fill()
                  ctx.strokeStyle = n.id === selected ? pal.label : isHover ? pal.c.blue : (dark ? '#1c1c1e' : '#ffffff')
                  ctx.lineWidth = n.id === selected || isHover ? 2 : 1; ctx.stroke()
                }
                ctx.globalAlpha = 1
              }}
              autoPauseRedraw={false}
            />

            {/* zoom controls, pinned to the graph's top-right corner */}
            <div className="liquid glass absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-[14px]">
              {[
                { icon: Plus, label: 'Zoom in', run: () => fg.current?.zoom(fg.current.zoom() * 1.4, 300) },
                { icon: Minus, label: 'Zoom out', run: () => fg.current?.zoom(fg.current.zoom() / 1.4, 300) },
                { icon: Maximize2, label: 'Fit everything', run: () => fg.current?.zoomToFit(500, 50) },
                { icon: Crosshair, label: 'Centre on selected account', run: () => {
                  const n = graph.nodes.find(x => x.id === selected) as GNode | undefined
                  if (n) { fg.current?.centerAt(n.x, n.y, 500); fg.current?.zoom(2.4, 500) }
                } },
              ].map(b => (
                <button key={b.label} onClick={b.run} aria-label={b.label} title={b.label}
                  className="grid size-9 place-items-center border-b border-separator text-label-2 transition last:border-0 hover:bg-fill-2 hover:text-label active:scale-90">
                  <b.icon className="size-4" />
                </button>
              ))}
            </div>

            {/* legend, pinned to the graph's bottom-left corner */}
            <div className="glass pointer-events-none absolute bottom-3 left-3 right-14 z-10 flex w-fit flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] px-3 py-2 text-[11px] text-label-2">
              <span className="flex items-center gap-1.5"><span className="size-2.5 shrink-0 rounded-full bg-green" />Person · colour = band, size = impact</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 shrink-0 rounded-[3px] ring-2 ring-red" />System · border = sensitivity</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 shrink-0 rounded-full bg-orange" />Reachable colleague</span>
            </div>
            <div className="pointer-events-none absolute left-4 top-3.5 z-10 hidden items-center gap-1 text-[11px] text-label-3 md:flex">
              <MousePointerClick className="size-3.5" /> Drag to pan · Ctrl + scroll to zoom
            </div>

            <AnimatePresence>
              {wheelHint && (
                <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.5 } }}
                  className="pointer-events-none absolute inset-x-0 top-14 z-20 flex justify-center">
                  <span className="liquid glass-strong rounded-full px-3.5 py-1.5 text-[13px] font-medium text-label-2">
                    Hold <kbd className="rounded-md bg-fill px-1.5 font-sans">Ctrl</kbd> or <kbd className="rounded-md bg-fill px-1.5 font-sans">⌘</kbd> and scroll to zoom
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </Glass>
        </div>

        <div className="space-y-4">
          {sel && blast && (
            <Glass key={sel.id} strong>
              <SectionTitle icon={Network} hue="red">Selected account</SectionTitle>
              <div className="text-[20px] font-bold tracking-tight">{sel.label}</div>
              <div className="text-[13px] text-label-3">{sel.department}</div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <BandBadge band={sel.band ?? 'Low'} /><ThreatBadge type={sel.threat_type ?? null} compact />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {([['Systems', blast.direct.size, 'blue'], ['Sensitive', blast.sensitive.size, 'red'], ['Colleagues', blast.lateral.size, 'orange']] as const).map(([l, v, h], i) => (
                  <motion.div key={l} className="rounded-[14px] bg-fill-2 p-2.5" initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.08 }}>
                    <div className="text-[26px] font-bold leading-none tabular-nums" style={{ color: pal.ink[h] }}>{v}</div>
                    <div className="mt-1 text-[11px] text-label-3">{l}</div>
                  </motion.div>
                ))}
              </div>
              <ul className="mt-4 overflow-hidden rounded-[14px] bg-fill-2">
                {[...blast.direct].map(s => {
                  const n = data.nodes.find(x => x.id === s)!
                  const h = SENSITIVITY_HUE[n.sensitivity ?? 1]
                  return (
                    <li key={s} className="flex items-center gap-2 border-b border-separator px-3 py-2 text-[13px] last:border-0">
                      <Server className="size-3.5" style={{ color: pal.c[h] }} />
                      <span>{n.label}</span>
                      <span className="ml-auto text-[11px] font-semibold tabular-nums" style={{ color: pal.ink[h] }}>S{n.sensitivity}</span>
                    </li>
                  )
                })}
              </ul>
              <Link to={`/app/users/${sel.id}`} className="mt-4 flex items-center justify-center gap-1 text-[14px] font-semibold text-accent-ink">
                Open investigation <ChevronRight className="size-4" />
              </Link>
            </Glass>
          )}
          <Glass delay={0.1} className="!p-3">
            <SearchField value={q} onChange={setQ} placeholder="Find an account" className="mb-2" />
            <ul className="max-h-[300px] space-y-0.5 overflow-y-auto">
              {users.map(u => (
                <li key={u.id}>
                  <button onClick={() => { setSelected(u.id); const n = graph.nodes.find(x => x.id === u.id) as GNode | undefined; if (n) fg.current?.centerAt(n.x, n.y, 600) }}
                    className={`flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left text-[14px] transition ${u.id === selected ? 'bg-accent text-white' : 'hover:bg-fill-2'}`}>
                    <span className="size-2 rounded-full ring-2 ring-white/60" style={{ background: pal.c[BAND_HUE[u.band ?? 'Low']] }} />
                    <span className="truncate">{u.label}</span>
                    <span className={`ml-auto text-[12px] tabular-nums ${u.id === selected ? 'text-white/80' : 'text-label-3'}`}>{Math.round(u.score ?? 0)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Glass>
        </div>
      </div>
    </Page>
  )
}
