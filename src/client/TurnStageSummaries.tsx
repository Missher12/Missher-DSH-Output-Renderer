import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AssistantChatData, ToolCallBlock } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { OutputInjected } from './Assistant.tsx'
import { ImageActivity } from './ReadImage.tsx'
import { ProgressMarkdown } from './ReportedProgress.tsx'
import { TimelineDisclosure } from './TimelineDisclosure.tsx'
import { WebSearchRow } from './WebSearch.tsx'
import {
  activityFamily, activityGroupLabel, toolAction, toolArgs, toolDetail, toolFailed, toolPhase, toolResultText,
  type ActivityFamily, type Timeline, type TimelineEntry,
} from './stage-summary.ts'

const ACTIVITY_INTERVAL_MS = 900

/** A burst only replaces the last announcement at the next tick. The previous text stays mounted. */
export function useActivityNote(activity: string): string {
  const [note, setNote] = useState(activity)
  const pending = useRef(activity)
  const lastPublished = useRef(Date.now())
  const timeout = useRef<number>()
  useEffect(() => {
    pending.current = activity
    if (timeout.current !== undefined || activity === note) return
    timeout.current = window.setTimeout(() => {
      timeout.current = undefined
      if (pending.current === note) return
      lastPublished.current = Date.now()
      setNote(pending.current)
    }, Math.max(0, ACTIVITY_INTERVAL_MS - (Date.now() - lastPublished.current)))
  }, [activity, note])
  useEffect(() => () => {
    window.clearTimeout(timeout.current)
    timeout.current = undefined
  }, [])
  return note
}

const icons: Record<ActivityFamily | 'question' | 'error', ReactNode> = {
  read: <><rect x="3" y="2" width="10" height="12" rx="1.5" /><path d="M6 5.5h4m-4 3h4m-4 3h2" /></>,
  find: <><circle cx="6.7" cy="6.7" r="3.7" /><path d="m9.5 9.5 3.4 3.4" /></>,
  command: <><rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d="m5 6 2 2-2 2m3.5 0H11" /></>,
  edit: <path d="M3 10.5 10.5 3a1.8 1.8 0 0 1 2.5 2.5L5.5 13l-3 .5.5-3ZM9.5 4l2.5 2.5" />,
  web: <><circle cx="8" cy="8" r="5.5" /><path d="M2.5 8h11M8 2.5c3.3 3.1 3.3 7.9 0 11-3.3-3.1-3.3-7.9 0-11Z" /></>,
  browse: <><rect x="1.8" y="3" width="12.4" height="10" rx="1.5" /><path d="M2 6h12" /></>,
  other: <path d="m8 2 1.4 4.4L14 8l-4.6 1.6L8 14 6.4 9.6 2 8l4.4-1.6L8 2Z" />,
  question: <path d="M2.5 4A1.5 1.5 0 0 1 4 2.5h8A1.5 1.5 0 0 1 13.5 4v6a1.5 1.5 0 0 1-1.5 1.5H7l-3 2v-2A1.5 1.5 0 0 1 2.5 10Z" />,
  error: <><circle cx="8" cy="8" r="5.5" /><path d="M8 5v3.7m0 2.3h.01" /></>,
}

function ActivityIcon({ icon }: { icon: keyof typeof icons }) {
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[icon]}</svg>
}

type Props = {
  timeline: Timeline
  closed: boolean
  text: OutputInjected['outputText']
  useOutputPreferences: Parameters<typeof WebSearchRow>[0]['useOutputPreferences']
  renderResponse: (assistant: AssistantChatData) => ReactNode
  renderImage: (call: ToolCallBlock) => ReturnType<typeof ImageActivity>
  inspectCall?: (callId: string) => void
  revealQuestion?: OutputInjected['revealQuestion']
}

function questions(call: ToolCallBlock): string[] {
  try {
    const args: unknown = JSON.parse(toolArgs(call) ?? '{}')
    if (typeof args !== 'object' || args === null || !('questions' in args) || !Array.isArray(args.questions)) return []
    return args.questions.flatMap((item: unknown) => item !== null && typeof item === 'object' && 'question' in item
      && typeof item.question === 'string' ? [item.question] : [])
  } catch (_error) {
    return []
  }
}

function ToolDetail({ call, text, useOutputPreferences, inspectCall }: {
  call: ToolCallBlock
} & Pick<Props, 'text' | 'useOutputPreferences' | 'inspectCall'>) {
  if (call.name === 'web_search') return <WebSearchRow t={text} useOutputPreferences={useOutputPreferences}
    callId={call.callId} toolName={call.name} phase={toolPhase(call)} block={call} />
  const action = text(toolAction(call))
  const detail = toolDetail(call)
  const label = detail ? `${action} · ${detail}` : action
  return inspectCall
    ? <button type="button" className="dsh-output-timeline-caption dsh-output-activity-detail" title={label}
        onClick={() => inspectCall(call.callId)}>{label}</button>
    : <div className="dsh-output-activity-detail" title={label}>{label}</div>
}

function TimelineItem({ entry, text, renderImage, renderResponse, useOutputPreferences, inspectCall, revealQuestion }:
  Omit<Props, 'timeline' | 'closed'> & { entry: TimelineEntry }) {
  switch (entry.kind) {
    case 'note':
      return <div className="dsh-output-summary" data-output-stage-note>
        <ProgressMarkdown text={entry.text} t={text} running={entry.running} />
      </div>
    case 'response':
      return renderResponse(entry.assistant)
    case 'image':
      return renderImage(entry.call)
    case 'group': {
      const icon = activityFamily(entry.calls[0]!.name)
      return <TimelineDisclosure className="dsh-output-activity-group" caption={<>
        <ActivityIcon icon={icon} /><span>{activityGroupLabel(entry.calls, text)}</span>
      </>}>
        <div className="dsh-output-activity-details">{entry.calls.map(call => <ToolDetail key={call.callId}
          call={call} text={text} useOutputPreferences={useOutputPreferences} inspectCall={inspectCall} />)}</div>
      </TimelineDisclosure>
    }
    case 'question': {
      const prompts = questions(entry.call)
      const reply = toolResultText(entry.call)
      return <TimelineDisclosure className="dsh-output-question" caption={<>
        <ActivityIcon icon="question" /><span>{text(toolPhase(entry.call) === 'result' ? 'activityAskQuestion' : 'waitingForAnswer')}</span>
      </>}>
        <div className="dsh-output-activity-details">
          {prompts.map((prompt, i) => <p key={i}>{prompt}</p>)}
          {revealQuestion && <button type="button" className="dsh-output-timeline-caption" onClick={() => {
            if (!revealQuestion(entry.call.callId)) inspectCall?.(entry.call.callId)
          }}>{text('openQuestion')}</button>}
          {reply && <div className="dsh-output-activity-result">{reply}</div>}
        </div>
      </TimelineDisclosure>
    }
    case 'error': {
      const detail = toolResultText(entry.call)
      const stopped = toolFailed(entry.call) && (entry.call.error?.code === 'interrupted'
        || (entry.call.meta as { stopped?: unknown } | undefined)?.stopped === true)
      const label = text(stopped ? 'stopped' : 'activityFailed').replace('{action}', text(toolAction(entry.call)))
      const caption = <><ActivityIcon icon="error" /><span>{label}</span></>
      return detail ? <TimelineDisclosure className="dsh-output-activity-error" caption={caption}>
        <div className="dsh-output-activity-details dsh-output-activity-result">{detail}</div>
      </TimelineDisclosure> : <div className="dsh-output-timeline-caption">{caption}</div>
    }
    case 'retry':
      return <div className="dsh-output-timeline-caption"><ActivityIcon icon="error" />{text('activityRetry')}</div>
  }
}

export function TurnStageSummaries({ timeline, closed, ...props }: Props) {
  const { text } = props
  return <div className="dsh-output-timeline-entries">
    {timeline.entries.map(entry => <div key={entry.id} data-output-entry={entry.kind}>
      <TimelineItem entry={entry} {...props} />
    </div>)}
    {closed && timeline.system.length > 0 && <TimelineDisclosure className="dsh-output-system-drawer"
      caption={text('systemDetails').replace('{count}', String(timeline.system.length))}>
      <div className="dsh-output-activity-details">{timeline.system.map(entry => <details key={entry.id}>
        <summary>{text(entry.label === 'context' ? 'systemContext' : 'thinking')}{entry.name ? ` · ${entry.name}` : ''}</summary>
        <div className="dsh-output-activity-result">{entry.text}</div>
      </details>)}</div>
    </TimelineDisclosure>}
  </div>
}
