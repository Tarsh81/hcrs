import clsx from 'clsx'
import { motion } from 'framer-motion'
import { ArrowDown, ArrowUp, ChevronRight, Moon, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiskRings } from '../components/RiskRings'
import { BandBadge, Empty, ErrorBox, Glass, Loading, Page, Picker, SearchField, Segmented, Sparkline, ThreatBadge } from '../components/ui'
import type { Band, UserSummary } from '../lib/api'
import { useApi } from '../lib/hooks'
import { BAND_HUE, useTheme } from '../lib/theme'

type Key = 'priority' | 'score' | 'impact' | 'delta_7d' | 'pseudonym'

export function People() {
  const { data, error, reload } = useApi<UserSummary[]>('/api/users')
  const [q, setQ] = useState('')
  const [dept, setDept] = useState('All')
  const [band, setBand] = useState<'all' | Band>('all')
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: 'priority', dir: -1 })
  const nav = useNavigate()
  const { pal } = useTheme()

  const rows = useMemo(() => {
    if (!data) return []
    const s = q.toLowerCase()
    return data
      .filter(u => (dept === 'All' || u.department === dept) && (band === 'all' || u.band === band) &&
        [u.pseudonym, u.role, u.department, u.user_id].some(x => x.toLowerCase().includes(s)))
      .sort((a, b) => {
        const va = a[sort.key], vb = b[sort.key]
        return (typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number)) * sort.dir
      })
  }, [data, q, dept, band, sort])

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Loading />
  const depts = ['All', ...Array.from(new Set(data.map(u => u.department))).sort()]
  const open = (id: string) => nav(`/app/users/${id}`)

  const Th = ({ k, children, className }: { k: Key; children: string; className?: string }) => (
    <th className={clsx('px-3 py-2.5 font-medium', className)} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button className={clsx('inline-flex items-center gap-1 transition hover:text-label', sort.key === k && 'text-accent-ink')}
        onClick={() => setSort(s => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }))}>
        {children}
        {sort.key === k && (sort.dir === -1 ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </th>
  )

  return (
    <Page title="People" subtitle="Everyone appears under a pseudonym. Revealing a real identity needs a logged reason, from the investigation page.">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={q} onChange={setQ} placeholder="Search role, department, ID" className="w-full sm:w-72" />
        <Picker value={dept} onChange={setDept} label="Department" className="w-48" options={depts.map(d => ({ value: d, label: d === 'All' ? 'All departments' : d }))} />
        <Segmented<'all' | Band> value={band} onChange={setBand} options={[
          { value: 'all', label: 'All' }, { value: 'High', label: 'High' }, { value: 'Medium', label: 'Medium' }, { value: 'Low', label: 'Low' },
        ]} />
        <span className="ml-auto text-[13px] text-label-3">{rows.length} of {data.length}</span>
      </div>

      {/* phones: list */}
      <Glass className="!p-2 md:hidden">
        {!rows.length && <Empty icon={UsersRound} title="No one matches" />}
        <ul>
          {rows.map(u => (
            <li key={u.user_id}>
              <button onClick={() => open(u.user_id)} className="flex w-full items-center gap-3 rounded-[14px] p-2.5 text-left hover:bg-fill-2">
                <RiskRings score={u.score} size={44} showBand={false} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">{u.pseudonym}</div>
                  <div className="truncate text-[12px] text-label-3">{u.role} · {u.department}</div>
                </div>
                <ThreatBadge type={u.threat_type} compact />
                <ChevronRight className="size-4 text-label-3" />
              </button>
            </li>
          ))}
        </ul>
      </Glass>

      {/* tablet / desktop: table */}
      <Glass className="hidden overflow-x-auto !p-2 md:block">
        {!rows.length && <Empty icon={UsersRound} title="No one matches" />}
        {!!rows.length && (
          <table className="w-full min-w-[860px] text-left text-[14px]">
            <thead className="text-[12px] text-label-3">
              <tr className="border-b border-separator">
                <Th k="pseudonym">Employee</Th>
                <Th k="score">Risk</Th>
                <th className="px-3 py-2.5 font-medium">Diagnosis</th>
                <Th k="impact">Impact</Th>
                <Th k="priority">Priority</Th>
                <Th k="delta_7d">7-day change</Th>
                <th className="px-3 py-2.5 font-medium">Last 14 days</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u, i) => (
                <motion.tr key={u.user_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.012, 0.35) }}
                  onClick={() => open(u.user_id)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(u.user_id)}
                  className="group cursor-pointer border-b border-separator last:border-0 focus:outline-none focus-visible:bg-accent/10">
                  <td className="rounded-l-[12px] px-3 py-2.5 group-hover:bg-fill-2">
                    <div className="flex items-center gap-3">
                      <RiskRings score={u.score} size={36} showBand={false} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold">{u.pseudonym}
                          {u.shift === 'night' && <Moon className="size-3 text-indigo" aria-label="night shift" />}</div>
                        <div className="truncate text-[12px] text-label-3">{u.role} · {u.department}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 group-hover:bg-fill-2">
                    <div className="flex items-center gap-2">
                      <span className="w-7 text-[17px] font-bold tabular-nums" style={{ color: pal.ink[BAND_HUE[u.band]] }}>{Math.round(u.score)}</span>
                      <BandBadge band={u.band} />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 group-hover:bg-fill-2"><ThreatBadge type={u.threat_type} status={u.threat_status} compact /></td>
                  <td className="px-3 py-2.5 tabular-nums text-label-2 group-hover:bg-fill-2">{Math.round(u.impact)}</td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums group-hover:bg-fill-2">{u.priority.toFixed(1)}</td>
                  <td className="px-3 py-2.5 tabular-nums group-hover:bg-fill-2"
                    style={{ color: u.delta_7d > 5 ? pal.ink.red : u.delta_7d < -5 ? pal.ink.green : pal.label3 }}>
                    {u.delta_7d > 0 ? '+' : ''}{u.delta_7d.toFixed(1)}
                  </td>
                  <td className="rounded-r-[12px] px-3 py-2.5 group-hover:bg-fill-2"><Sparkline values={u.sparkline} hue={BAND_HUE[u.band]} width={90} height={26} /></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
      </Glass>
    </Page>
  )
}
