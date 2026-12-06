import { Check, ChevronLeft, ChevronRight, History, RotateCcw, Search, X } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DiagnosisCard, ImpactCard, ReasonsCard, ScoreCard } from '../components/UserInsights'
import { BandBadge, Button, Empty, ErrorBox, Glass, Loading, Page, SectionTitle, ThreatBadge, Tint } from '../components/ui'
import { applyQuery, readQuery, SORTS } from '../lib/alertSort'
import { api, type Alert, type UserDetail } from '../lib/api'
import { useApi } from '../lib/hooks'
import { QUADRANT_HUE } from '../lib/theme'
import { TrendChart } from './UserProfile'
import { useToast } from '../components/Toast'

/** One alert on its own page: triage actions, the evidence, and previous / next in the current sort order. */
export function AlertPage() {
  const { alertId = '' } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const { data: alerts, error, reload, setData } = useApi<Alert[]>('/api/alerts')
  const q = readQuery(params)
  const ordered = useMemo(() => applyQuery(alerts ?? [], q), [alerts, q.sort, q.dir, q.type, q.status]) // eslint-disable-line react-hooks/exhaustive-deps
  const a = alerts?.find(x => x.alert_id === alertId)
  const { data: d } = useApi<UserDetail>(a ? `/api/users/${a.user_id}` : null)

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!alerts) return <Loading />
  const qs = params.toString() ? `?${params.toString()}` : ''
  if (!a) {
    return <Glass className="mx-auto mt-10 max-w-md"><Empty icon={Search} title="Alert not found" text="It may have been cleared after a reset." />
      <div className="text-center"><Link to={`/app/alerts${qs}`} className="font-semibold text-accent-ink">Back to alerts</Link></div></Glass>
  }

  const idx = ordered.findIndex(x => x.alert_id === a.alert_id)
  const prev = idx > 0 ? ordered[idx - 1] : null
  const next = idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null
  const sortLabel = SORTS.find(s => s.value === q.sort)?.label.toLowerCase()

  const save = async (id: string, verdict: Alert['status'], note: string) => {
    setData(cur => (cur ?? []).map(x => (x.alert_id === id ? { ...x, status: verdict } : x)))
    await api.post(`/api/alerts/${id}/feedback`, { verdict, note })
  }
  const setVerdict = async (verdict: Alert['status']) => {
    const before = a.status, id = a.alert_id, who = a.pseudonym
    await save(id, verdict, `Marked ${verdict} from the alert page`)
    toast({
      tone: 'done',
      text: verdict === 'open' ? `${who} reopened` : `${who} marked ${verdict === 'confirmed' ? 'as a confirmed threat' : 'benign'}`,
      undo: () => save(id, before, 'Undo from the alert page'),
    })
    if (verdict !== 'open' && next) nav(`/app/alerts/${next.alert_id}${qs}`) // triage flow: move on to the next one
  }

  return (
    <Page
      eyebrow={<Link to={`/app/alerts${qs}`} className="inline-flex items-center hover:underline"><ChevronLeft className="-ml-1 size-4" />Alerts</Link>}
      title={a.pseudonym}
      subtitle={<span className="flex flex-wrap items-center gap-2">
        {a.role} · {a.department} · {a.date}
        <BandBadge band={a.band} /><ThreatBadge type={a.threat_type} status={a.threat_status} />
        <Tint hue={QUADRANT_HUE[a.quadrant]}>{a.quadrant}</Tint>
        {a.status !== 'open' && <Tint hue={a.status === 'confirmed' ? 'red' : 'green'}>{a.status === 'confirmed' ? 'Confirmed' : 'Benign'}</Tint>}
      </span>}
      actions={<>
        {a.status === 'open' ? (
          <>
            <Button variant="destructive" onClick={() => setVerdict('confirmed')}><Check className="size-4" /> Confirm threat</Button>
            <Button variant="gray" onClick={() => setVerdict('benign')}><X className="size-4" /> Mark benign</Button>
          </>
        ) : (
          <Button variant="gray" onClick={() => setVerdict('open')}><RotateCcw className="size-4" /> Reopen</Button>
        )}
        <Link to={`/app/users/${a.user_id}`}><Button variant="tinted">Full investigation <ChevronRight className="size-4" /></Button></Link>
      </>}>

      <div className="flex items-center justify-between gap-3">
        <Button variant="gray" size="sm" disabled={!prev} onClick={() => prev && nav(`/app/alerts/${prev.alert_id}${qs}`)}>
          <ChevronLeft className="size-4" /> {prev ? prev.pseudonym : 'Previous'}
        </Button>
        <span className="text-[13px] text-label-3">{idx >= 0 ? `${idx + 1} of ${ordered.length}` : 'Not in the current filter'} · by {sortLabel}</span>
        <Button variant="gray" size="sm" disabled={!next} onClick={() => next && nav(`/app/alerts/${next.alert_id}${qs}`)}>
          {next ? next.pseudonym : 'Next'} <ChevronRight className="size-4" />
        </Button>
      </div>

      {!d ? <Loading label="Loading the evidence" /> : (
        <div className="space-y-4" key={a.alert_id}>
          <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
            <ScoreCard d={d} />
            <DiagnosisCard diag={d.diagnosis} delay={0.05} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
            <ReasonsCard d={d} delay={0.1} />
            <div className="space-y-4">
              <ImpactCard d={d} delay={0.15} />
              <Glass delay={0.2}>
                <SectionTitle icon={History} hue="blue">30-day history</SectionTitle>
                <TrendChart d={d} height={200} />
              </Glass>
            </div>
          </div>
        </div>
      )}
    </Page>
  )
}
