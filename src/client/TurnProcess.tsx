import { memo, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import { Assistant, type OutputInjected } from './Assistant.tsx'
import { ImageActivity, SessionImageGallery } from './ReadImage.tsx'
import { duration, LiveTurnProgress } from './LiveTurnProgress.tsx'
import { TimelineBody, TimelineChevron } from './TimelineDisclosure.tsx'
import { TurnStageSummaries } from './TurnStageSummaries.tsx'
import { activeTimelineTitle, beforeNativeInteraction, projectTimeline, toolPhase, turnAnswerStep } from './stage-summary.ts'

type Props = ChatNodeViewProps<'turn-process'> & InjectFace<OutputInjected> & { renderFactorySlot?: unknown }
type Turn = Extract<Props['node']['location'], { kind: 'turn' }>['turn']

const EMPTY_KEYS: readonly string[] = []

function chatSeatKey(key: string): string {
  const escaped = key.replace(/[^a-z0-9_-]/giu, char => '\\' + char.codePointAt(0)!.toString(16) + ' ')
  return `[data-chat-node-key="${escaped}"]`
}

/** De-duplicate the prefix. Native input and everything that follows it stay at their own seats. */
function projectedSeatStyles(turn: number, timelineId: string, prefix: ReturnType<typeof beforeNativeInteraction>): string {
  const seat = `[data-chat-turn="${turn}"]`
  const control = `${seat}[data-chat-flow-kind="turn-process"]`
  const flow = `html[data-dsh-output-renderer="cards"] :is([data-slot="conversation.chat.flow"], [data-chat-flow]):has(> ${control} [data-output-timeline="${timelineId}"])`
  const group = `${flow} > ${seat}[data-chat-group-key]`
  const source = ':is([data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="tool-call"], [data-chat-flow-kind="context"], [data-chat-flow-kind="model-retry"])'
  const answer = '.dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer])'
  const keep = `${answer}, [data-tool="ask_user_question"]`
  const owned = prefix?.keys.length ? `:is(${prefix.keys.map(chatSeatKey).join(', ')})` : ''
  const managed = owned || source
  const member = `${seat}${managed}:not(:has(${keep}))`
  const deduplicate = prefix?.keys.length === 0 ? '' : `
${flow} > ${member},
${group} ${member},
${group}:has(${managed}):not(:has([data-chat-flow-kind]:not(${managed}), ${keep})) { display: none !important; }
`
  const sourceHidden = prefix?.keys.length === 0 ? '' : `, ${member}`
  const groupRow = `${seat}[data-chat-node-key]:not([hidden], :empty, :has(> [data-slot="conversation.chat.node"]:empty)${sourceHidden})`
  const groupContent = `${group} [data-step-process-content]`
  const nativeBoundary = prefix ? `${group} ${seat}${chatSeatKey(prefix.boundaryKey)},\n` : ''
  // The host gives its next seat 16px and resets the gap inside a step group.
  // Only visible group rows count as neighbours, so the first uses the outer gap alone.
  return `
${deduplicate}
${flow} > ${control} ~ ${seat}:not([data-chat-flow-kind="turn-tail"]),
${group} > [data-step-process-body] { --dsh-chat-flow-gap: 10px !important; }
${nativeBoundary}${groupContent} > ${groupRow} { margin-block-start: 0; }
${groupContent} > ${groupRow} ~ ${groupRow} { margin-block-start: var(--dsh-chat-flow-gap); }
${flow} ${seat}[data-chat-flow-kind="assistant-step"] ${answer} :is(.dsh-output-thinking, .dsh-output-stopped) {
  display: none;
}
`
}

export function ProcessToggle({ children, open, toggle, bodyId, buttonRef }: {
  children: ReactNode; open: boolean; toggle: () => void; bodyId: string
  buttonRef?: React.Ref<HTMLButtonElement>
}) {
  return <button ref={buttonRef} type="button" className="dsh-output-process-caption" data-output-process-toggle
    aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
    {children}<TimelineChevron />
  </button>
}

function TurnTimeline({ turn, ...props }: Props & { turn: Turn }) {
  const { node, useChat, outputText, useOutputPreferences, renderFactorySlot, loadImage, renderMessageImages, t } = props
  const { textSize } = useOutputPreferences(state => state.value)
  const nodes = useChat(snapshot => snapshot.nodes)
  const id = node.data.turn
  const keys = useChat(snapshot => snapshot.locations?.getTurn(id) ?? EMPTY_KEYS)
  const tools = nodes.turnDataSource(id, 'tool-call')
  const assistants = nodes.turnDataSource(id, 'assistant-step')
  const contexts = nodes.turnDataSource(id, 'context')
  const retries = nodes.turnDataSource(id, 'model-retry')
  const calls = useSyncExternalStore(tools.subscribe, tools.getSnapshot)
  const steps = useSyncExternalStore(assistants.subscribe, assistants.getSnapshot)
  const contextRows = useSyncExternalStore(contexts.subscribe, contexts.getSnapshot)
  const retryRows = useSyncExternalStore(retries.subscribe, retries.getSnapshot)
  const closed = turn.status === 'closed'
  const reason = turn.end?.data.reason.kind
  const stopped = reason === 'aborted' || reason === 'interrupted'
  const closingStep = closed ? turnAnswerStep(node.data.answerStep, steps.at(-1)) : null
  const prefix = useMemo(() => beforeNativeInteraction(nodes, keys),
    [nodes, keys, calls, steps, contextRows, retryRows])
  const sourceData = prefix?.data
  const browserEnd = stopped || !closed && prefix ? 'stopped' : reason === 'error' ? 'failed' : undefined
  const timeline = useMemo(() => projectTimeline(
    sourceData ? calls.filter(call => sourceData.has(call)) : calls,
    sourceData ? steps.filter(step => sourceData.has(step)) : steps,
    sourceData ? contextRows.filter(row => sourceData.has(row)) : contextRows,
    sourceData ? retryRows.filter(row => sourceData.has(row)) : retryRows,
    closingStep, !closed, browserEnd,
  ), [calls, steps, contextRows, retryRows, closingStep, closed, sourceData, browserEnd])
  const activity = !closed && !prefix ? activeTimelineTitle(timeline, steps.at(-1), outputText) : undefined
  const [replayOpen, setReplayOpen] = useState(false)
  const [mounted, setMounted] = useState(!closed)
  const bodyId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const wasClosed = useRef(closed)
  useLayoutEffect(() => {
    if (!wasClosed.current && closed && body.current?.contains(document.activeElement)
      && !document.activeElement?.closest('[data-output-entry="browser"]')) {
      button.current?.focus({ preventScroll: true })
    }
    wasClosed.current = closed
  }, [closed])
  const css = useMemo(() => projectedSeatStyles(id, bodyId, prefix), [id, bodyId, prefix])
  const start = turn.start?.time
  const hasBrowser = timeline.entries.some(entry => entry.kind === 'browser')
  const hasProcess = timeline.entries.some(entry => entry.kind !== 'browser') || timeline.system.length > 0
  const elapsed = start === undefined || turn.end === undefined ? undefined : Math.max(1000, turn.end.time - start)
  const label = elapsed === undefined ? outputText('processDetails') : `${outputText('processElapsed')} ${duration(elapsed, t)}`
  const endStatus = stopped ? outputText('stopped') : reason === 'error' ? outputText('processFailed') : undefined
  const caption = endStatus ? `${label} · ${endStatus}` : label

  return <section className="dsh-output-timeline" data-output-timeline={bodyId} data-output-text-size={textSize}>
    <style>{css}</style>
    {closed && (hasProcess
      ? <ProcessToggle buttonRef={button} bodyId={bodyId} open={replayOpen} toggle={() => {
        setMounted(true)
        setReplayOpen(!replayOpen)
      }}>{caption}</ProcessToggle>
      : elapsed !== undefined && <span className="dsh-output-process-caption">{caption}</span>)}
    {!closed && <LiveTurnProgress start={start} text={outputText} t={t} />}
    <div className="dsh-output-timeline-body" ref={body}>
      <TimelineBody id={bodyId} open={!closed || replayOpen || hasBrowser}>
        {(!closed || mounted || hasBrowser) && <TurnStageSummaries timeline={timeline} activity={activity}
        closed={closed} browserOnly={closed && !replayOpen && hasBrowser} text={outputText}
        renderBrowserPreview={attachment => <SessionImageGallery attachments={[attachment]}
          loadImage={loadImage} renderFactorySlot={renderFactorySlot} t={outputText}
          renderMessageImages={typeof renderMessageImages === 'function'
            ? images => renderMessageImages({ images: images.map(image => ({ attachment: image })), align: 'start' })
            : undefined} />}
        inspectCall={props.inspectCall} renderImage={call => <ImageActivity t={outputText} callId={call.callId}
          toolName={call.name} phase={toolPhase(call)} block={call} loadImage={loadImage} renderFactorySlot={renderFactorySlot}
          renderMessageImages={typeof renderMessageImages === 'function'
            ? attachments => renderMessageImages({ images: attachments.map(attachment => ({ attachment })), align: 'start' })
            : undefined} />}
        renderResponse={assistant => <Assistant {...props} inTimeline groupPart="response"
          node={{ ...node, kind: 'assistant-step', data: assistant }} />} />}
      </TimelineBody>
    </div>
  </section>
}

export const TurnProcess = memo(function TurnProcess(props: Props) {
  const layout = props.useOutputPreferences(state => state.value.layout)
  const { location } = props.node
  const turn = location.kind === 'turn' || location.kind === 'step' ? location.turn : undefined
  return layout === 'cards' && turn ? <TurnTimeline key={`${props.sessionId}:${props.node.data.turn}`} {...props} turn={turn} /> : null
})
