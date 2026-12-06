import { motion } from 'framer-motion'
import { HeartHandshake, Lightbulb, Lock, PartyPopper } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RiskRings } from '../components/RiskRings'
import { ErrorBox, Glass, IconSquare, Loading, Page, Picker, SectionTitle } from '../components/ui'
import type { Band, UserSummary } from '../lib/api'
import { useApi } from '../lib/hooks'
import { BAND_HUE, useChart } from '../lib/theme'

interface Me {
  user_id: string; score: number; band: Band; message: string
  tips: { behaviour: string; tip: string }[]
  trend: { date: string; score: number }[]
  privacy_note: string
}

export function EmployeeView() {
  const { data: users } = useApi<UserSummary[]>('/api/users')
  const [uid, setUid] = useState('')
  const ch = useChart()
  const { pal } = ch
  useEffect(() => {
    if (users && !uid) setUid((users.find(u => u.threat_type === 'careless') ?? users[0]).user_id)
  }, [users, uid])
  const { data: me, error, reload } = useApi<Me>(uid ? `/api/me/${uid}` : null)

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!users || !me) return <Loading />
  const hue = BAND_HUE[me.band]
  const color = pal.c[hue]

  return (
    <Page title="Employee View"
      subtitle="What employees see about themselves: their own score, why it is what it is, and how to lower it. Transparency turns monitoring into coaching."
      actions={
        <Picker value={uid} onChange={setUid} label="Preview as" className="w-[280px] max-w-full"
          options={users.map(u => ({ value: u.user_id, label: u.pseudonym, hint: u.role, group: u.department, search: u.user_id }))
            .sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label))} />
      }>
      <div className="mx-auto max-w-4xl space-y-4">
        <Glass strong className="relative overflow-hidden !p-7">
          <div className="pointer-events-none absolute -left-20 -top-24 size-80 rounded-full blur-3xl" style={{ background: color, opacity: 0.2 }} />
          <div className="relative grid items-center gap-7 md:grid-cols-[auto_1fr]">
            <div className="mx-auto"><RiskRings score={me.score} size={190} label="Your security score" key={uid} /></div>
            <div>
              <div className="caption">Your security score</div>
              <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight">{me.message}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-label-2">
                Your score reflects security-relevant habits over the last week. Older events fade automatically, so good habits bring it down quickly.
              </p>
            </div>
          </div>
        </Glass>

        <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
          <Glass delay={0.1}>
            <SectionTitle icon={Lightbulb} hue="yellow">How to improve</SectionTitle>
            {me.tips.length ? (
              <ul className="overflow-hidden rounded-[16px] bg-fill-2">
                {me.tips.map((t, i) => (
                  <motion.li key={t.tip} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.08 }}
                    className="flex gap-3 border-b border-separator p-3.5 last:border-0">
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-bold text-white">{i + 1}</span>
                    <div>
                      <div className="text-[14px] font-semibold">{t.behaviour}</div>
                      <div className="mt-0.5 text-[13px] leading-snug text-label-2">{t.tip}</div>
                    </div>
                  </motion.li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-3 rounded-[16px] bg-green/12 p-4 text-[14px] font-medium text-green-ink">
                <IconSquare icon={PartyPopper} hue="green" size={30} /> Nothing to fix right now. Keep it up!
              </div>
            )}
          </Glass>
          <Glass delay={0.15}>
            <SectionTitle icon={HeartHandshake} hue="pink">Your last two weeks</SectionTitle>
            <div className="h-40">
              <ResponsiveContainer>
                <AreaChart data={me.trend} margin={{ left: -30, right: 4 }}>
                  <defs>
                    <linearGradient id="me" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={color} stopOpacity={0.4} /><stop offset="1" stopColor={color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tickFormatter={d => d.slice(8)} tick={ch.tick} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={ch.tick} axisLine={false} tickLine={false} />
                  <Tooltip {...ch.tooltip} cursor={{ stroke: pal.grid }} />
                  <Area type="monotone" dataKey="score" name="Score" stroke={color} fill="url(#me)" strokeWidth={2.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex gap-2.5 rounded-[14px] bg-fill-2 p-3 text-[12px] leading-relaxed text-label-2">
              <Lock className="mt-0.5 size-4 shrink-0 text-accent-ink" /> {me.privacy_note}
            </div>
          </Glass>
        </div>
      </div>
    </Page>
  )
}
