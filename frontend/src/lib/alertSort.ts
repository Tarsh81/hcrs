import type { Alert, ThreatType } from './api'

export type SortKey = 'priority' | 'score' | 'impact' | 'date' | 'name' | 'status'
export type Filter = 'all' | ThreatType
export type StatusFilter = 'all' | 'open' | 'closed'

export const SORTS: { value: SortKey; label: string }[] = [
  { value: 'priority', label: 'Priority' },
  { value: 'score', label: 'Risk score' },
  { value: 'impact', label: 'Damage potential' },
  { value: 'date', label: 'Date' },
  { value: 'name', label: 'Name' },
  { value: 'status', label: 'Status' },
]

const STATUS_ORDER: Record<Alert['status'], number> = { open: 0, confirmed: 1, benign: 2 }

/** Sort + filter state lives in the URL so the list, the alert page and the back button agree. */
export function readQuery(p: URLSearchParams) {
  const sort = (SORTS.some(s => s.value === p.get('sort')) ? p.get('sort') : 'priority') as SortKey
  const dir = p.get('dir') === 'asc' ? 1 : -1
  const type = (p.get('type') ?? 'all') as Filter
  const status = (p.get('status') ?? 'all') as StatusFilter
  return { sort, dir: dir as 1 | -1, type, status }
}

export function applyQuery(list: Alert[], q: ReturnType<typeof readQuery>): Alert[] {
  const val = (a: Alert): number | string => {
    switch (q.sort) {
      case 'score': return a.score
      case 'impact': return a.impact
      case 'date': return a.date
      case 'name': return a.pseudonym
      case 'status': return -STATUS_ORDER[a.status]
      default: return a.priority
    }
  }
  return list
    .filter(a => (q.type === 'all' || a.threat_type === q.type) &&
      (q.status === 'all' || (q.status === 'open' ? a.status === 'open' : a.status !== 'open')))
    .sort((a, b) => {
      const va = val(a), vb = val(b)
      const c = typeof va === 'string' ? va.localeCompare(vb as string, undefined, { numeric: true }) : va - (vb as number)
      return c * q.dir || b.priority - a.priority
    })
}
