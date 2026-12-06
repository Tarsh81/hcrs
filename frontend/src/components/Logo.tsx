import { useId } from 'react'

/** HCRS mark: a shield holding a partial ring (the score) in the brand gradient. */
export function LogoMark({ size = 30 }: { size?: number }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0a84ff" /><stop offset="0.55" stopColor="#5e5ce6" /><stop offset="1" stopColor="#bf5af2" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${id}-bg)`} />
      <rect x="2" y="2" width="60" height="60" rx="16" fill="none" stroke="white" strokeOpacity="0.35" />
      <path d="M32 13 47 19v11c0 10-6.5 17.5-15 20.5C23.5 47.5 17 40 17 30V19z" fill="white" fillOpacity="0.18" stroke="white" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="32" cy="31" r="7.5" fill="none" stroke="white" strokeOpacity="0.35" strokeWidth="3.2" />
      <path d="M32 23.5a7.5 7.5 0 1 1-7.1 5.1" fill="none" stroke="white" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <span className="leading-tight">
          <span className="block text-[15px] font-bold tracking-[-0.02em]">HCRS</span>
          <span className="block text-[11px] font-medium text-label-3">Human Cyber Risk Score</span>
        </span>
      )}
    </span>
  )
}
