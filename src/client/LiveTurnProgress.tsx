import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Keep the fold marker with its Turn and add progress below DSH's live status. */
export function LiveTurnProgress({ children, nativeControl, folded, activity }: {
  children: ReactNode; nativeControl: ReactNode; folded: boolean; activity: ReactNode
}) {
  const marker = useRef<HTMLSpanElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [footer, setFooter] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const anchor = marker.current
    const flow = anchor?.closest('[data-slot="conversation.chat.flow"], [data-chat-flow]')
    if (!anchor || !flow) return
    const seat = anchor.closest('[data-chat-flow-kind="turn-process"]')
    const update = () => {
      setFooter(flow.querySelector<HTMLElement>(':scope > [data-chat-running]'))
    }
    // The host handles its own clock and the running row's visibility.
    const observer = new MutationObserver(update)
    observer.observe(flow, { childList: true })
    update()
    return () => {
      observer.disconnect()
      const doc = anchor.ownerDocument
      const liveControl = flow.querySelector(':scope > [data-chat-running] .dsh-output-native-toggle')
      if (content.current?.contains(doc.activeElement) || liveControl === doc.activeElement) queueMicrotask(() => {
        if (doc.activeElement === doc.body) {
          seat?.querySelector<HTMLButtonElement>('[data-output-process-toggle]')?.focus({ preventScroll: true })
        }
      })
    }
  }, [])

  // The status span is separate from the announcement and the divider.
  const indicator = footer?.querySelector<HTMLElement>(':scope > span:not([role], [aria-hidden])')
  const expanded = footer !== null && nativeControl != null && !folded
  useLayoutEffect(() => {
    if (!expanded || !footer) return
    const toggle = footer.querySelector<HTMLButtonElement>('.dsh-output-native-toggle')
    const viewport = footer.closest('[data-conversation-scroll]')
    if (!toggle || !viewport || toggle !== footer.ownerDocument.activeElement) return
    // Let DSH finish sizing the revealed rows before checking whether the header was pushed offscreen.
    let reveal = 0
    const layout = window.requestAnimationFrame(() => {
      reveal = window.requestAnimationFrame(() => {
        if (toggle.getBoundingClientRect().top < viewport.getBoundingClientRect().top) {
          toggle.scrollIntoView({ block: 'center', inline: 'nearest' })
        }
      })
    })
    return () => {
      window.cancelAnimationFrame(layout)
      window.cancelAnimationFrame(reveal)
    }
  }, [expanded, footer])

  return <>
    <span ref={marker} hidden data-output-live-folded={folded || undefined}
      data-output-live-expanded={expanded || undefined} />
    {footer ? <>
      {createPortal(nativeControl, indicator ?? footer)}
      {createPortal(activity, footer)}
    </> : <div className="dsh-output-live-progress" ref={content}>
      {children}
      {activity}
    </div>}
  </>
}
