import { motion } from 'framer-motion'
import { ClipboardList, EyeOff, FileClock, Hand, Scale, ScrollText, ShieldHalf, UserCheck } from 'lucide-react'
import { Empty, Glass, IconSquare, Page, SectionTitle, Tint } from '../components/ui'
import { useApi } from '../lib/hooks'
import type { Hue } from '../lib/theme'

const PRINCIPLES: { icon: typeof EyeOff; hue: Hue; title: string; text: string }[] = [
  { icon: EyeOff, hue: 'indigo', title: 'Pseudonymous by default', text: 'Analysts see "Employee 1024", not names. Revealing an identity needs a written reason and is logged.' },
  { icon: Hand, hue: 'orange', title: 'Human in the loop', text: 'A score prioritises review. It never triggers automatic disciplinary action and is not proof of intent.' },
  { icon: ScrollText, hue: 'blue', title: 'Metadata, not content', text: 'Only security-relevant metadata (sign-ins, volumes, tool names) is analysed, never file or message contents.' },
  { icon: UserCheck, hue: 'green', title: 'Transparent to employees', text: 'Every employee can see their own score, the reasons and how to improve it.' },
  { icon: Scale, hue: 'teal', title: 'Fairness checked', text: 'False-alarm rates are compared across shifts and departments so no group is penalised for legitimate patterns.' },
  { icon: FileClock, hue: 'gray', title: 'Purpose and retention', text: 'Data is used only for security risk management and is kept for a defined, limited period.' },
]

const DPDP = [
  ['Purpose limitation', 'Processing is limited to the stated security purpose, and employees are informed.'],
  ['Legitimate use', 'Employment-related processing may rely on legitimate use. Monitoring beyond that needs its own legal basis.'],
  ['Data minimisation', 'Only the features needed for scoring are derived. Raw content is never stored.'],
  ['Security safeguards', 'Role-based access, audit logging and encryption in transit in a real deployment.'],
  ['Retention', 'Event data is deleted after the configured retention window.'],
]

interface AuditRow { id: number; ts: string; action: string; user_id: string; reason: string; actor: string }

export function Privacy() {
  const { data: audit } = useApi<AuditRow[]>('/api/audit')
  return (
    <Page title="Privacy & Ethics"
      subtitle="Because HCRS analyses people's behaviour, privacy and responsible use are security requirements, not extras.">
      <Glass className="!p-2">
        <ul className="grid md:grid-cols-2">
          {PRINCIPLES.map((p, i) => (
            <motion.li key={p.title} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.04 }}
              className="flex gap-3.5 rounded-[16px] p-3.5">
              <IconSquare icon={p.icon} hue={p.hue} size={34} />
              <div>
                <h3 className="text-[15px] font-semibold">{p.title}</h3>
                <p className="mt-0.5 text-[13px] leading-snug text-label-2">{p.text}</p>
              </div>
            </motion.li>
          ))}
        </ul>
      </Glass>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.25fr]">
        <Glass delay={0.15}>
          <SectionTitle icon={ShieldHalf} hue="blue">India's DPDP Act 2023</SectionTitle>
          <ul className="overflow-hidden rounded-[16px] bg-fill-2">
            {DPDP.map(([t, d]) => (
              <li key={t} className="border-b border-separator px-3.5 py-2.5 last:border-0">
                <div className="text-[14px] font-semibold">{t}</div>
                <div className="text-[13px] leading-snug text-label-2">{d}</div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] leading-relaxed text-label-3">
            This prototype uses only simulated employees. A real deployment needs legal review, a published monitoring policy and a DPIA.
          </p>
        </Glass>

        <Glass delay={0.2}>
          <SectionTitle icon={ClipboardList} hue="orange" right={`${audit?.length ?? 0} entries`}>Audit log</SectionTitle>
          {audit?.length ? (
            <div className="max-h-[360px] overflow-y-auto rounded-[16px] bg-fill-2">
              <ul>
                {audit.map((a, i) => (
                  <motion.li key={a.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.03, 0.4) }}
                    className="border-b border-separator px-3.5 py-2.5 last:border-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Tint hue={a.action === 'reveal_identity' ? 'red' : 'gray'}>{a.action.replace(/_/g, ' ')}</Tint>
                      <span className="text-[13px] font-semibold">{a.user_id}</span>
                      <span className="ml-auto text-[11px] tabular-nums text-label-3">{a.ts.replace('T', ' ').slice(0, 16)} UTC</span>
                    </div>
                    <div className="mt-1 text-[13px] text-label-2">{a.reason}</div>
                  </motion.li>
                ))}
              </ul>
            </div>
          ) : (
            <Empty icon={ClipboardList} title="Nothing logged yet" text="Identity reveals and analyst verdicts appear here. Try Reveal identity on any investigation." />
          )}
        </Glass>
      </div>
    </Page>
  )
}
