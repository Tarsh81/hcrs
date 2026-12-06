import { AnimatePresence, motion } from 'framer-motion'
import {
  Bot, FileText, Fingerprint, HardDriveDownload, Mail, MousePointerClick, ShieldAlert, Usb, Video, type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { FeedEvent } from '../lib/api'
import { useApi } from '../lib/hooks'
import type { Hue } from '../lib/theme'
import { IconSquare, spring } from './ui'

const ICON: Record<string, [LucideIcon, Hue]> = {
  login: [Fingerprint, 'blue'], mfa_push: [Fingerprint, 'indigo'], file_access: [FileText, 'gray'],
  download: [HardDriveDownload, 'teal'], usb_write: [Usb, 'orange'], email_external: [Mail, 'blue'],
  ai_tool: [Bot, 'yellow'], security_warning: [ShieldAlert, 'orange'], phishing_sim: [MousePointerClick, 'pink'],
  deepfake_sim: [Video, 'purple'],
}

/** Today's events replayed as a stack of notifications so the dashboard feels live. */
export function LiveFeed({ rows = 6 }: { rows?: number }) {
  const { data } = useApi<FeedEvent[]>('/api/events/recent?limit=160')
  const [cursor, setCursor] = useState(0)

  useEffect(() => {
    if (!data?.length) return
    const id = setInterval(() => setCursor(c => c + 1), 3400) // calm: one new notification every few seconds
    return () => clearInterval(id)
  }, [data])

  if (!data?.length) return <p className="text-[13px] text-label-3">Waiting for events…</p>
  const ordered = [...data].reverse()
  const n = ordered.length
  const visible = Array.from({ length: Math.min(rows, n) }, (_, i) => ({
    ...ordered[(((cursor - i) % n) + n) % n], key: cursor - i,
  }))

  return (
    <ul className="space-y-2" aria-live="off">
      <AnimatePresence initial={false}>
        {visible.map((e, i) => {
          const [Icon, hue] = ICON[e.type] ?? [FileText, 'gray' as Hue]
          return (
            <motion.li key={e.key} layout transition={spring}
              initial={{ opacity: 0, y: -12, scale: 0.97, filter: 'blur(4px)' }} animate={{ opacity: 1 - i * 0.1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={`flex items-center gap-3 rounded-[16px] p-2.5 ${e.risky ? 'bg-red/10 ring-1 ring-red/25' : 'bg-fill-2'}`}>
              <IconSquare icon={Icon} hue={e.risky ? 'red' : hue} size={30} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <Link to={`/app/users/${e.user_id}`} className="font-semibold hover:underline">{e.pseudonym}</Link>
                  <span className="shrink-0 tabular-nums text-label-3">
                    {new Date(e.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="truncate text-[13px] text-label-2">{e.description}</div>
              </div>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}
