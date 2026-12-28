import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { AssistantChatData, ToolCallBlock } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { OutputInjected } from './Assistant.tsx'
import { ImageActivity } from './ReadImage.tsx'
import { ProgressMarkdown } from './ReportedProgress.tsx'
import { TimelineDisclosure } from './TimelineDisclosure.tsx'
import type { Attachment } from './read-image.ts'
import {
  activityIcon, activityGroupLabel, keepInCollapsedTimeline, toolAction, toolDetailLabel, toolFailed, toolResultText,
  type ActivitySymbol, type ActivityTitle, type Timeline, type TimelineEntry,
} from './stage-summary.ts'

const ACTIVITY_INTERVAL_MS = 900
const THINKING_DELAY_MS = 420
type Caption = Pick<ActivityTitle, 'text' | 'icon'>

/** A burst only replaces the last announcement at the next tick. The previous text stays mounted. */
function useActivityNote({ text, icon }: Caption): Caption {
  const [note, setNote] = useState({ text, icon })
  const pending = useRef(note)
  const lastPublished = useRef(Date.now())
  const timeout = useRef<number>()
  useEffect(() => {
    pending.current = { text, icon }
    if (timeout.current !== undefined || (text === note.text && icon === note.icon)) return
    timeout.current = window.setTimeout(() => {
      timeout.current = undefined
      if (pending.current.text === note.text && pending.current.icon === note.icon) return
      lastPublished.current = Date.now()
      setNote(pending.current)
    }, Math.max(0, ACTIVITY_INTERVAL_MS - (Date.now() - lastPublished.current)))
  }, [text, icon, note])
  useEffect(() => () => {
    window.clearTimeout(timeout.current)
    timeout.current = undefined
  }, [])
  return note
}

const icons: Record<ActivitySymbol | 'error', ReactNode> = {
  read: <><rect x="3" y="2" width="10" height="12" rx="1.5" /><path d="M6 5.5h4m-4 3h4m-4 3h2" /></>,
  find: <><circle cx="6.7" cy="6.7" r="3.7" /><path d="m9.5 9.5 3.4 3.4" /></>,
  command: <><rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d="m5 6 2 2-2 2m3.5 0H11" /></>,
  edit: <path d="M3 10.5 10.5 3a1.8 1.8 0 0 1 2.5 2.5L5.5 13l-3 .5.5-3ZM9.5 4l2.5 2.5" />,
  web: <><circle cx="8" cy="8" r="5.5" /><path d="M2.5 8h11M8 2.5c3.3 3.1 3.3 7.9 0 11-3.3-3.1-3.3-7.9 0-11Z" /></>,
  browse: <><rect x="1.8" y="3" width="12.4" height="10" rx="1.5" /><path d="M2 6h12" /></>,
  session: <><rect x="2" y="3" width="12" height="10" rx="2" /><path d="M5 6.5h6m-6 3h4" /></>,
  send: <path d="M13.5 7.5a5.5 5 0 0 1-5.5 5c-.5 0-1 0-1.5-.2L3 13.5l.8-2.9A4.6 4.6 0 0 1 2.5 7.5a5.5 5 0 0 1 11 0Z" />,
  wait: <><circle cx="8" cy="8" r="5.5" /><path d="M8 4.7V8l2 1.4" /></>,
  other: <path d="m8 2 1.4 4.4L14 8l-4.6 1.6L8 14 6.4 9.6 2 8l4.4-1.6L8 2Z" />,
  error: <><circle cx="8" cy="8" r="5.5" /><path d="M8 5v3.7m0 2.3h.01" /></>,
}

function ActivityIcon({ icon }: { icon: keyof typeof icons }) {
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-output-activity-icon={icon}>{icons[icon]}</svg>
}

function LiveCaption({ activity }: { activity: Caption }) {
  const note = useActivityNote(activity)
  const label = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const element = label.current
    if (!element) return
    const measure = () => element.toggleAttribute('data-overflow', element.scrollWidth > element.clientWidth)
    measure()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [note.text])
  return <><ActivityIcon icon={note.icon} />
    <span ref={label} className="dsh-output-live-title" data-output-live-title title={note.text}>
      <span key={note.text}>{note.text}</span>
    </span>
  </>
}

type Props = {
  timeline: Timeline
  closed: boolean
  mediaOnly?: boolean
  activity?: ActivityTitle
  text: OutputInjected['outputText']
  renderResponse: (assistant: AssistantChatData) => ReactNode
  renderImage: (call: ToolCallBlock, strip?: Attachment[]) => ReturnType<typeof ImageActivity>
  renderBrowserPreview?: (preview: Attachment) => ReactNode
  inspectCall?: (callId: string) => void
}

function ToolDetail({ call, text, inspectCall }: {
  call: ToolCallBlock
} & Pick<Props, 'text' | 'inspectCall'>) {
  const icon = activityIcon(call.name)
  const label = toolDetailLabel(call, text)
  const content = <><ActivityIcon icon={icon === 'web' ? 'find' : icon} /><span>{label}</span></>
  return inspectCall
    ? <button type="button" className="dsh-output-activity-detail" onClick={() => inspectCall(call.callId)}>{content}</button>
    : <div className="dsh-output-activity-detail" title={label}>{content}</div>
}

const TimelineItem = memo(function TimelineItem({ entry, activity, text, renderImage, renderResponse, renderBrowserPreview, inspectCall }:
  Omit<Props, 'timeline' | 'closed' | 'mediaOnly'> & { entry: TimelineEntry }) {
  switch (entry.kind) {
    case 'note':
      return <div className="dsh-output-summary" data-output-stage-note>
        <ProgressMarkdown text={entry.text} t={text} running={entry.running} />
      </div>
    case 'response':
      return renderResponse(entry.assistant)
    case 'image':
      return renderImage(entry.call, entry.strip)
    case 'browser': {
      const status = text(entry.state === 'running' ? 'browserRunning' : entry.state === 'finished'
        ? 'browserFinished' : entry.state === 'failed' ? 'browserFailed' : 'browserStopped')
      return <article className="dsh-output-browser" data-output-browser-state={entry.state} data-output-media-card
        data-output-media-compact={entry.state !== 'running' || undefined}>
        <header className="dsh-output-browser-header">
          <ActivityIcon icon={entry.state === 'failed' ? 'error' : 'browse'} />
          <div className="dsh-output-browser-label">
            <span className="dsh-output-browser-status" role="status">
              {entry.action && <span className="dsh-output-browser-action" title={entry.action}>{entry.action}</span>}
              <span className="dsh-output-browser-provider">{status}</span>
            </span>
            {inspectCall && (entry.state === 'failed' || entry.state === 'stopped') &&
              <button className="dsh-output-browser-details" type="button" onClick={() => inspectCall(entry.callId)}>
                {text('imageInspect')}
              </button>}
          </div>
        </header>
        {entry.preview && <div className="dsh-output-browser-preview" data-output-media-preview
          data-output-compact-preview={entry.state !== 'running' || undefined}>
          {renderBrowserPreview?.(entry.preview) ?? text('imagesUnavailable')}
        </div>}
      </article>
    }
    case 'group': {
      const icon = activityIcon(entry.calls[0]!.name)
      return <TimelineDisclosure className="dsh-output-activity-group" caption={activity ? <LiveCaption activity={activity} /> : <>
        <ActivityIcon icon={icon} /><span className="dsh-output-activity-summary">{activityGroupLabel(entry.calls, text)}</span>
      </>}>
        {() => <div className="dsh-output-activity-details">{entry.calls.map(call => <ToolDetail key={call.callId}
          call={call} text={text} inspectCall={inspectCall} />)}</div>}
      </TimelineDisclosure>
    }
    case 'error': {
      const detail = toolResultText(entry.call)
      const stopped = toolFailed(entry.call) && (entry.call.error?.code === 'interrupted'
        || (entry.call.meta as { stopped?: unknown } | undefined)?.stopped === true)
      const label = text(stopped ? 'stopped' : 'activityFailed').replace('{action}', text(toolAction(entry.call)))
      const caption = <><ActivityIcon icon="error" /><span>{label}</span></>
      return detail ? <TimelineDisclosure className="dsh-output-activity-error" caption={caption}>
        {() => <div className="dsh-output-activity-details dsh-output-activity-result">{detail}</div>}
      </TimelineDisclosure> : <div className="dsh-output-timeline-caption">{caption}</div>
    }
    case 'retry':
      return <div className="dsh-output-timeline-caption"><ActivityIcon icon="error" />{text('activityRetry')}</div>
  }
})

export function TurnStageSummaries({ timeline, closed, mediaOnly, activity, ...props }: Props) {
  const { text } = props
  const thinking = activity !== undefined && !activity.groupId
  const delayThinking = thinking && timeline.entries.length > 0
  const [thinkingReady, setThinkingReady] = useState(false)
  useEffect(() => {
    if (!delayThinking) {
      setThinkingReady(false)
      return
    }
    const timeout = window.setTimeout(() => setThinkingReady(true), THINKING_DELAY_MS)
    return () => window.clearTimeout(timeout)
  }, [delayThinking])
  return <div className="dsh-output-timeline-entries">
    {timeline.entries.filter(entry => !mediaOnly || keepInCollapsedTimeline(entry)).map(entry =>
      <div key={entry.id} data-output-entry={entry.kind} data-output-keep-visible={keepInCollapsedTimeline(entry) || undefined}>
      <TimelineItem entry={entry} activity={entry.id === activity?.groupId ? activity : undefined} {...props} />
    </div>)}
    {thinking && (!delayThinking || thinkingReady) && <div className="dsh-output-timeline-caption"
      data-output-entry="activity" role="status"><LiveCaption activity={activity} /></div>}
    {closed && !mediaOnly && timeline.system.length > 0 && <TimelineDisclosure className="dsh-output-system-drawer"
      caption={text('systemDetails').replace('{count}', String(timeline.system.length))}>
      {() => <div className="dsh-output-activity-details">{timeline.system.map(entry => {
        const label = entry.label === 'prompt' ? 'systemPromptUpdate' : entry.label === 'context' ? 'systemContext' : 'thinking'
        return <TimelineDisclosure key={entry.id} caption={<span>{text(label)}{entry.name && ' · ' + entry.name}</span>}>
          {() => <div className="dsh-output-system-text">{entry.text}</div>}
        </TimelineDisclosure>
      })}</div>}
    </TimelineDisclosure>}
  </div>
}
