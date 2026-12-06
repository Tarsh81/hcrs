import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, Info, Undo2 } from 'lucide-react'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { spring } from './ui'

interface Toast { id: number; text: string; tone: 'done' | 'info'; undo?: () => void }
const Ctx = createContext<(t: Omit<Toast, 'id'>) => void>(() => {})

/** Calm, forgiving feedback: a quiet confirmation at the bottom, with Undo where an action can be reversed. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const dismiss = (id: number) => setToasts(ts => ts.filter(t => t.id !== id))
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++seq.current
    setToasts(ts => [...ts.slice(-2), { ...t, id }])
    window.setTimeout(() => dismiss(id), t.undo ? 6000 : 3600) // longer when there is something to undo
  }, [])
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.35 } }} transition={spring}
              className="liquid glass-strong pointer-events-auto flex max-w-md items-center gap-3 rounded-full py-2 pl-3 pr-2 text-[14px] font-medium">
              {t.tone === 'done'
                ? <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...spring, delay: 0.1 }}>
                    <CircleCheck className="size-5 text-green" />
                  </motion.span>
                : <Info className="size-5 text-accent-ink" />}
              <span>{t.text}</span>
              {t.undo && (
                <button onClick={() => { t.undo!(); dismiss(t.id) }}
                  className="neu-press ml-1 inline-flex items-center gap-1 rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-accent-ink">
                  <Undo2 className="size-3.5" /> Undo
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}

export const useToast = () => useContext(Ctx)
