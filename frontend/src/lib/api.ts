export const API_BASE: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export type Band = 'Low' | 'Medium' | 'High'
export type ThreatType = 'compromised' | 'insider' | 'careless'

export interface UserSummary {
  user_id: string
  pseudonym: string
  department: string
  role: string
  privilege: number
  shift: string
  score: number
  band: Band
  today_score: number
  peak_day: number
  delta_7d: number
  threat_type: ThreatType | null
  threat_status: 'none' | 'clear' | 'mixed'
  threat_title: string
  confidence: number
  impact: number
  priority: number
  quadrant: string
  sparkline: number[]
}

export interface Reason {
  source: 'rule' | 'baseline' | 'anomaly'
  code: string
  title: string
  detail: string
  points?: number
  category?: string
  z?: number
  share?: number
  basis?: string
}

export interface Diagnosis {
  status: 'none' | 'clear' | 'mixed'
  label: ThreatType | null
  confidence: number
  probabilities: Record<ThreatType, number>
  title: string
  summary: string
  actions: string[]
}

export interface UserDetail extends UserSummary {
  profile: {
    department: string; role: string; privilege: number; shift: string; home_city: string
    devices: string[]; systems: { id: string; name: string; sensitivity: number }[]
  }
  breakdown: {
    day: number; date: string; decay_factor: number
    components: { key: string; label: string; raw: number; weight: number; points: number }[]
  }
  reasons: { rules: Reason[]; baseline: Reason[]; anomaly: Reason[] }
  diagnosis: Diagnosis
  impact_detail: {
    score: number
    factors: Record<string, { value: number; weight: number; points: number }>
    systems: { id: string; name: string; sensitivity: number }[]
    lateral_users: string[]
    lateral_count: number
  }
  trend: { day: number; date: string; score: number; rules: number; baseline: number; anomaly: number; band: Band }[]
  what_if: { code: string; title: string; score_without: number; band_without: Band; drop: number }[]
  events: FeedEvent[]
}

export interface FeedEvent {
  ts: string; day: number; type: string; user_id: string; pseudonym: string
  description: string; risky: boolean; simulated: boolean
}

export interface Summary {
  today: string
  employees: number
  bands: Record<Band, number>
  threat_types: Record<ThreatType, number>
  quadrants: Record<string, number>
  avg_score: number
  events_today: number
  events_total: number
  ai_era_events_7d: number
  daily: { day: number; date: string; avg: number; high: number; medium: number }[]
  by_department: { department: string; avg: number; max: number; count: number }[]
  top: UserSummary[]
  weights: Record<string, number>
  simulations: number
}

export interface Alert {
  alert_id: string; user_id: string; pseudonym: string; department: string; role: string
  score: number; band: Band; impact: number; priority: number; quadrant: string
  threat_type: ThreatType | null; threat_title: string; threat_status: string; confidence: number
  date: string; top_reasons: string[]; status: 'open' | 'confirmed' | 'benign'
}

export interface Scenario { title: string; description: string; threat: boolean }

export interface SimResult {
  user_id: string; scenario: string; events_added: number
  before: UserSummary; after: UserSummary; detail: UserDetail
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch { /* keep status text */ }
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

export const api = {
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
}
