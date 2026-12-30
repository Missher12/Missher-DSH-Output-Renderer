import { useCallback, useId, useState, type ReactNode } from 'react'

export function TimelineBody({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  // React 18 and 19 handle an empty inert prop differently. Keep nested controls
  // out of the tab order as soon as their containing timeline is collapsed.
  const setBody = useCallback((body: HTMLDivElement | null) => {
    body?.toggleAttribute('inert', !open)
  }, [open])
  return <div ref={setBody} id={id} className="dsh-output-timeline-disclosure" data-open={open || undefined}
    aria-hidden={!open || undefined}>
    <div className="dsh-output-timeline-disclosure-clip">{children}</div>
  </div>
}

export function TimelineChevron() {
  return <span className="dsh-output-process-chevron" aria-hidden="true" />
}

export function TimelineDisclosure({ caption, className, children }: {
  caption: ReactNode; className?: string; children: () => ReactNode
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [visited, setVisited] = useState(false)
  return <div className={className}>
    <button type="button" className="dsh-output-timeline-caption" aria-expanded={open} aria-controls={id} onClick={() => {
      setOpen(!open)
      setVisited(true)
    }}>{caption}<TimelineChevron /></button>
    <TimelineBody id={id} open={open}>{visited && children()}</TimelineBody>
  </div>
}
