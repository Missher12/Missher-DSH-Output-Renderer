import { useEffect, useState } from 'react'
import type { Translate } from './locales.ts'
import whaleMask from './assets/running-whale@2x.png'

// DSH's static whale frame is the fallback for reduced motion and browsers without masks.
const WHALE_AT_REST = 'M8.844 13.742C8.967 12.328 8.45 10.4 8.45 9.65C8.45 8.94 8.88 8.43 9.6 8.43C11.285 8.43 12.106 8.281 12.685 8.104C13.71 7.791 14.585 6.768 15.055 5.945C15.137 5.803 14.99 5.641 14.829 5.671C13.829 5.86 12.828 5.376 11.827 4.978C10.659 4.514 9.491 4.707 8.935 4.876C8.805 4.915 8.658 4.819 8.636 4.686C8.468 3.643 7.405 2.615 5.498 2.238C4.54 2.048 3.748 1.574 3.347 1.202C3.252 1.113 3.088 1.125 3.03 1.242C2.628 2.059 2.168 3.82 5.248 6.115C5.82 6.494 6.31 6.785 6.574 7.637C6.72 8.104 6.157 9.168 6.061 9.368C5.157 11.27 5.089 12.19 4.926 13.742'

export function duration(ms: number, t: (key: 'duration.hourUnit' | 'duration.minuteUnit' | 'duration.secondUnit') => string): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const seconds = total % 60
  return [
    hours > 0 ? `${hours}${t('duration.hourUnit')}` : '',
    total >= 60 ? `${minutes}${t('duration.minuteUnit')}` : '',
    `${seconds}${t('duration.secondUnit')}`,
  ].join('').trim()
}

function LiveClock({ start, t }: { start: number; t: Parameters<typeof duration>[1] }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(clock)
  }, [])
  return <time className="dsh-output-live-clock" dateTime={`PT${Math.max(0, Math.floor((now - start) / 1000))}S`}>
    {duration(now - start, t)}
  </time>
}

export function LiveTurnProgress({ activity, start, text, t }: {
  activity: string; start?: number; text: Translate; t: Parameters<typeof duration>[1]
}) {
  return <div className="dsh-output-live-progress" data-output-live>
    <div className="dsh-output-live-indicator">
      <span className="dsh-output-live-whale" aria-hidden="true">
        <span className="dsh-output-live-whale-motion" style={{ maskImage: `url("${whaleMask}")` }} />
        <svg width="100%" height="100%" viewBox="0 0 16 16" fill="none">
          <path d={WHALE_AT_REST} stroke="currentColor" />
        </svg>
      </span>
      <span className="dsh-output-live-label">{text('activityLive')}{start !== undefined ? ` · ${text('processElapsed')}` : ''}</span>
      {start !== undefined && <LiveClock key={start} start={start} t={t} />}
    </div>
    <span className="dsh-output-live-action" role="status" title={activity}><span key={activity}>{activity}</span></span>
  </div>
}
