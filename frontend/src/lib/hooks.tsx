import { animate, useReducedMotion } from 'framer-motion'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'

/* ---------- data version: bump after a simulation so every view refetches ---------- */
const VersionCtx = createContext<{ version: number; bump: () => void }>({ version: 0, bump: () => {} })

export function DataVersionProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0)
  const bump = useCallback(() => setVersion(v => v + 1), [])
  return <VersionCtx.Provider value={{ version, bump }}>{children}</VersionCtx.Provider>
}

export const useDataVersion = () => useContext(VersionCtx)

/* ---------- fetch hook ---------- */
export function useApi<T>(path: string | null) {
  const { version } = useDataVersion()
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!path) return
    let alive = true
    setLoading(true)
    api.get<T>(path)
      .then(d => { if (alive) { setData(d); setError(null) } })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : String(e)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [path, version, nonce])

  return { data, error, loading, reload: () => setNonce(n => n + 1), setData }
}

/* ---------- animated number ---------- */
export function useCountUp(target: number, duration = 1.1, decimals = 0) {
  const reduce = useReducedMotion()
  const [value, setValue] = useState(reduce ? target : 0)
  useEffect(() => {
    if (reduce) { setValue(target); return }
    const controls = animate(value, target, {
      duration, ease: [0.16, 1, 0.3, 1],
      onUpdate: v => setValue(v),
    })
    return () => controls.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])
  const f = 10 ** decimals
  return Math.round(value * f) / f
}
