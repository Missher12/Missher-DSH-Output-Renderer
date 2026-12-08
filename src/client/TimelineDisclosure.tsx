import { useId, useState, type ReactNode } from 'react'

export function TimelineBody({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  return <div id={id} className="dsh-output-timeline-disclosure" data-open={open || undefined}
    aria-hidden={!open || undefined} {...(!open ? { inert: '' } : {})}>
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
