import { memo, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import { Assistant, type OutputInjected } from './Assistant.tsx'
import { ImageActivity } from './ReadImage.tsx'
import { duration, LiveTurnProgress } from './LiveTurnProgress.tsx'
import { TimelineBody, TimelineChevron } from './TimelineDisclosure.tsx'
import { TurnStageSummaries, useActivityNote } from './TurnStageSummaries.tsx'
import { liveToolActivity, projectTimeline, toolPhase, turnAnswerStep } from './stage-summary.ts'

type Props = ChatNodeViewProps<'turn-process'> & InjectFace<OutputInjected> & { renderFactorySlot?: unknown }
type Turn = Extract<Props['node']['location'], { kind: 'turn' }>['turn']

/** De-duplicate projected source seats for this turn. Native replies, inputs and unrelated seats keep their positions. */
function projectedSeatStyles(turn: number, ownsQuestions: boolean): string {
  const seat = `[data-chat-turn="${turn}"]`
  const control = `${seat}[data-chat-flow-kind="turn-process"]`
  const flow = `html[data-dsh-output-renderer="cards"] :is([data-slot="conversation.chat.flow"], [data-chat-flow]):has(> ${control} [data-output-timeline])`
  const group = `${flow} > ${seat}[data-chat-group-key]`
  const source = ':is([data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="tool-call"], [data-chat-flow-kind="context"], [data-chat-flow-kind="model-retry"])'
  const keep = ownsQuestions ? '.dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer])'
    : '.dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer]), [data-tool="ask_user_question"]'
  const member = `${seat}${source}:not(:has(${keep}))`
  return `
${flow} > ${member},
${group} ${member},
${group}:not(:has([data-chat-flow-kind]:not(${source}), ${keep})) { display: none !important; }
${flow} ${seat}[data-chat-flow-kind="assistant-step"] .dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer]) :is(.dsh-output-thinking, .dsh-output-stopped) {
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
  const { node, useChat, outputText, useOutputPreferences, renderFactorySlot, loadImage, renderMessageImages, revealQuestion, t } = props
  const { textSize } = useOutputPreferences(state => state.value)
  const nodes = useChat(snapshot => snapshot.nodes)
  const id = node.data.turn
  const tools = nodes.turnDataSource(id, 'tool-call')
  const assistants = nodes.turnDataSource(id, 'assistant-step')
  const contexts = nodes.turnDataSource(id, 'context')
  const retries = nodes.turnDataSource(id, 'model-retry')
  const calls = useSyncExternalStore(tools.subscribe, tools.getSnapshot)
  const steps = useSyncExternalStore(assistants.subscribe, assistants.getSnapshot)
  const contextRows = useSyncExternalStore(contexts.subscribe, contexts.getSnapshot)
  const retryRows = useSyncExternalStore(retries.subscribe, retries.getSnapshot)
  const closed = turn.status === 'closed'
  const closingStep = closed ? turnAnswerStep(node.data.answerStep, steps.at(-1)) : null
  const timeline = useMemo(() => projectTimeline(calls, steps, contextRows, retryRows, closingStep, !closed),
    [calls, steps, contextRows, retryRows, closingStep, closed])
  const activity = useActivityNote(liveToolActivity(calls, steps.at(-1), outputText))
  const [replayOpen, setReplayOpen] = useState(false)
  const [mounted, setMounted] = useState(!closed)
  const bodyId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const wasClosed = useRef(closed)
  useLayoutEffect(() => {
    if (!wasClosed.current && closed && body.current?.contains(document.activeElement)) {
      button.current?.focus({ preventScroll: true })
    }
    wasClosed.current = closed
  }, [closed])
  const ownsQuestions = revealQuestion !== undefined
  const css = useMemo(() => projectedSeatStyles(id, ownsQuestions), [id, ownsQuestions])
  const start = turn.start?.time
  const hasProcess = timeline.entries.length > 0 || timeline.system.length > 0
  const elapsed = start === undefined || turn.end === undefined ? undefined : Math.max(1000, turn.end.time - start)
  const label = elapsed === undefined ? outputText('processDetails') : `${outputText('processElapsed')} ${duration(elapsed, t)}`
  const reason = turn.end?.data.reason.kind
  const stopped = reason === 'aborted' || reason === 'interrupted'
  const endStatus = stopped ? outputText('stopped') : reason === 'error' ? outputText('processFailed') : undefined
  const caption = endStatus ? `${label} · ${endStatus}` : label

  return <section className="dsh-output-timeline" data-output-timeline data-output-text-size={textSize}>
    <style>{css}</style>
    {closed && (hasProcess
      ? <ProcessToggle buttonRef={button} bodyId={bodyId} open={replayOpen} toggle={() => {
        setMounted(true)
        setReplayOpen(!replayOpen)
      }}>{caption}</ProcessToggle>
      : elapsed !== undefined && <span className="dsh-output-process-caption">{caption}</span>)}
    <div ref={body}>
      <TimelineBody id={bodyId} open={!closed || replayOpen}>
        {(!closed || mounted) && <TurnStageSummaries timeline={ownsQuestions ? timeline : {
          ...timeline, entries: timeline.entries.filter(entry => entry.kind !== 'question'),
        }} closed={closed} text={outputText} useOutputPreferences={useOutputPreferences} revealQuestion={revealQuestion}
        inspectCall={props.inspectCall} renderImage={call => <ImageActivity t={outputText} callId={call.callId}
          toolName={call.name} phase={toolPhase(call)} block={call} loadImage={loadImage} renderFactorySlot={renderFactorySlot}
          renderMessageImages={typeof renderMessageImages === 'function'
            ? attachments => renderMessageImages({ images: attachments.map(attachment => ({ attachment })), align: 'start' })
            : undefined} />}
        renderResponse={assistant => <Assistant {...props} inTimeline groupPart="response"
          node={{ ...node, kind: 'assistant-step', data: assistant }} />} />}
      </TimelineBody>
    </div>
    {!closed && <LiveTurnProgress activity={activity} start={start} text={outputText} t={t} />}
  </section>
}

export const TurnProcess = memo(function TurnProcess(props: Props) {
  const layout = props.useOutputPreferences(state => state.value.layout)
  const { location } = props.node
  const turn = location.kind === 'turn' || location.kind === 'step' ? location.turn : undefined
  return layout === 'cards' && turn ? <TurnTimeline key={`${props.sessionId}:${props.node.data.turn}`} {...props} turn={turn} /> : null
})
