import clsx from 'clsx'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, BellOff, ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RiskRings } from '../components/RiskRings'
import { Bar, Button, Empty, ErrorBox, Glass, Loading, Page, Picker, Segmented, ThreatBadge, Tint } from '../components/ui'
import { applyQuery, readQuery, SORTS, type Filter, type SortKey, type StatusFilter } from '../lib/alertSort'
import type { Alert, ThreatType } from '../lib/api'
import { useApi } from '../lib/hooks'
import { BAND_HUE, QUADRANT_HUE, THREAT, useTheme } from '../lib/theme'

export function Alerts() {
  const { data, error, reload } = useApi<Alert[]>('/api/alerts')
  const [params, setParams] = useSearchParams()
  const q = readQuery(params)
  const { pal } = useTheme()
  const list = useMemo(() => applyQuery(data ?? [], q), [data, q.sort, q.dir, q.type, q.status]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Loading />

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => next.set(k, v))
    setParams(next, { replace: true })
  }
  const setSort = (s: SortKey) => update({ sort: s, dir: s === 'name' ? 'asc' : 'desc' }) // names read A→Z, numbers high→low
  const open = data.filter(a => a.status === 'open').length
  const qs = params.toString()

  return (
    <Page title="Alerts"
      subtitle={<>{open} open of {data.length}. One alert per person at Medium or above. Each one opens on its own page.</>}
      note={open ? `sorted by ${SORTS.find(x => x.value === q.sort)?.label.toLowerCase()}` : 'all caught up ✓'}>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<Filter> value={q.type} onChange={v => update({ type: v })} options={[
          { value: 'all', label: 'All' },
          ...(Object.keys(THREAT) as ThreatType[]).map(t => ({ value: t, label: THREAT[t].short })),
        ]} />
        <Segmented<StatusFilter> value={q.status} onChange={v => update({ status: v })}
          options={[{ value: 'all', label: 'Any status' }, { value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} />
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[13px] text-label-3">Sort by</span>
          <Picker value={q.sort} onChange={v => setSort(v as SortKey)} label="Sort alerts by" className="w-[190px]" searchable={false}
            options={SORTS.map(s => ({ value: s.value, label: s.label }))} />
          <Button variant="gray" className="!h-11 !w-11 !px-0" onClick={() => update({ dir: q.dir === 1 ? 'desc' : 'asc' })}
            aria-label={q.dir === 1 ? 'Ascending, switch to descending' : 'Descending, switch to ascending'} title={q.dir === 1 ? 'Ascending' : 'Descending'}>
            {q.dir === 1 ? <ArrowUpNarrowWide className="size-4" /> : <ArrowDownWideNarrow className="size-4" />}
          </Button>
        </div>
      </div>

      <Glass className="!p-2">
        {!list.length && <Empty icon={BellOff} title="No alerts" text="Nothing matches these filters." />}
        {!!list.length && (
          <div className="hidden grid-cols-[52px_minmax(0,1.6fr)_120px_110px_70px_20px] gap-4 px-3 pb-2 pt-1 text-[12px] font-medium text-label-3 lg:grid">
            <span /><span>Employee</span><span>Damage potential</span><span>Quadrant</span><span className="text-right">Priority</span><span />
          </div>
        )}
        <ul>
          <AnimatePresence initial={false}>
            {list.map((a, i) => (
              <motion.li key={a.alert_id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }} transition={{ delay: Math.min(i * 0.03, 0.3) }}>
                <Link to={`/app/alerts/${a.alert_id}${qs ? `?${qs}` : ''}`}
                  className={clsx('grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-4 rounded-[16px] p-3 transition hover:bg-fill-2',
                    'lg:grid-cols-[52px_minmax(0,1.6fr)_120px_110px_70px_20px]', a.status !== 'open' && 'opacity-60')}>
                  <RiskRings score={a.score} size={52} showBand={false} />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold">{a.pseudonym}</span>
                      {a.status === 'open' && a.band === 'High' && <span className="size-2 rounded-full bg-red" aria-label="open, high risk" />}
                      <span className="truncate text-[13px] text-label-3">{a.role} · {a.department}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <ThreatBadge type={a.threat_type} status={a.threat_status} compact />
                      <span className="lg:hidden"><Tint hue={QUADRANT_HUE[a.quadrant]}>{a.quadrant}</Tint></span>
                      {a.status !== 'open' && <Tint hue={a.status === 'confirmed' ? 'red' : 'green'}>{a.status === 'confirmed' ? 'Confirmed' : 'Benign'}</Tint>}
                      <span className="text-[12px] text-label-3">{a.date.slice(5)}</span>
                    </div>
                    <div className="truncate text-[12px] text-label-3">{a.top_reasons.join(' · ')}</div>
                  </div>
                  <div className="hidden lg:block">
                    <div className="mb-1 text-[12px] tabular-nums text-label-2">{Math.round(a.impact)}</div>
                    <Bar value={a.impact} hue="teal" height={5} />
                  </div>
                  <div className="hidden lg:block"><Tint hue={QUADRANT_HUE[a.quadrant]}>{a.quadrant}</Tint></div>
                  <div className="text-right text-[15px] font-bold tabular-nums lg:block" style={{ color: pal.ink[BAND_HUE[a.band]] }}>
                    P{Math.round(a.priority)}
                  </div>
                  <ChevronRight className="hidden size-4 text-label-3 lg:block" />
                </Link>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </Glass>
    </Page>
  )
}
