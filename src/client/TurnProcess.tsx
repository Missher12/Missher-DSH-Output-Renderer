import { memo, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import type { OutputInjected } from './Assistant.tsx'
import { useThinkingOpen } from './Thinking.tsx'
import { LiveTurnProgress } from './LiveTurnProgress.tsx'
import { TurnStageSummaries } from './TurnStageSummaries.tsx'

type Props = ChatNodeViewProps<'turn-process'> & InjectFace<Pick<OutputInjected, 'hooks' | 'outputText' | 'sessionId'>>

function duration(ms: number, t: Props['t']): string {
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

/** A Turn can span several host step groups. Keep their native order and move the running header. */
function turnProcessStyles(turn: number): string {
  const seat = `[data-chat-turn="${turn}"]`
  const flow = ':is([data-slot="conversation.chat.flow"], [data-chat-flow])'
  const layout = `html[data-dsh-output-renderer="cards"] ${flow}`
  const control = `${seat}[data-chat-flow-kind="turn-process"]`
  const collapsed = ':is([data-output-process-toggle][aria-expanded="false"], [data-output-live-folded])'
  const row = `${layout}:has(> ${control} ${collapsed}) > ${seat}`
  const group = `${row}[data-chat-group-key]`
  const member = `:is(${row}, ${group} ${seat})`
  const process = ':is([data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="tool-call"], [data-chat-flow-kind="model-retry"], [data-chat-flow-kind="context"])'
  const answer = '.dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer]) .dsh-output-answer'
  const question = '[data-tool="ask_user_question"]:is([data-state="preparing"], [data-state="running"])'
  // Unknown native rows can contain an interaction or a diagnostic. Leave them in the flow.
  const otherNode = `[data-chat-flow-kind]:not(${process})`
  const running = '[data-chat-running]:not([data-holding])'
  const live = `${layout}:has(> ${control} [data-output-live-expanded]):has(> ${running})`
  // The first context node can precede the Turn control. The prompt and history precede both.
  const work = `${seat}:is(${process}, [data-chat-flow-kind="turn-process"], [data-chat-group-key])`
  return `
${group}:not(:focus-within, :has(${answer}, ${question}, ${otherNode})),
${member}${process}:not(:focus-within, :has(${answer}, ${question})),
${member}:has(${answer}) :is(.dsh-output-thinking, .dsh-output-stopped):not(:focus-within) { display: none !important; }
${live} > ${running} { order: 1; reading-order: 1; reading-flow: source-order; }
${live} > ${work},
${live} > ${work} ~ :not([data-chat-running]) { order: 2; reading-order: 2; reading-flow: source-order; }
`
}

export function ProcessToggle({ children, open, toggle, bodyId, ariaLabel, className = 'dsh-output-process-caption' }: {
  children?: ReactNode; open: boolean; toggle: () => void; bodyId?: string; ariaLabel?: string; className?: string
}) {
  return <button type="button" className={className} data-output-process-toggle
    aria-label={ariaLabel} aria-expanded={open} aria-controls={bodyId} onClick={event => {
      event.currentTarget.focus({ preventScroll: true })
      toggle()
    }}>
    {children}<span className="dsh-output-process-chevron" aria-hidden="true" />
  </button>
}

function LiveClock({ start, label, t }: { start: number; label: string; t: Props['t'] }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])
  return <>{label} {duration(now - start, t)}</>
}

/** Use the host's Turn seat for the timestamp and leave its actual messages and tools in place. */
export const TurnProcess = memo(function TurnProcess({ node, turnProcess, sessionId, useChat, useOutputPreferences, outputText, t }: Props) {
  const { layout, summaryMode, textSize } = useOutputPreferences(state => state.value)
  const [open, toggle] = useThinkingOpen(`${sessionId}:${node.data.turn}`)
  const turn = node.location.kind === 'turn' || node.location.kind === 'step' ? node.location.turn : undefined
  if (layout !== 'cards' || turn === undefined) return null
  const start = turn.start?.time
  const closed = turn.status === 'closed'
  const reason = turn.end?.data.reason.kind
  const stopped = reason === 'aborted' || reason === 'interrupted'
  const endStatus = stopped ? outputText('stopped') : reason === 'error' ? outputText('processFailed') : undefined
  const { inlineReasoning, messageCount, toolCallCount, subagentCount } = node.data
  const hasProcess = inlineReasoning || messageCount > 0 || toolCallCount > 0 || subagentCount > 0 || turnProcess?.hasContent
  const elapsed = start === undefined || turn.end === undefined ? undefined : Math.max(1000, turn.end.time - start)
  const recordedTime = elapsed === undefined ? outputText('processDetails') : `${outputText('processElapsed')} ${duration(elapsed, t)}`
  const label = !closed && start !== undefined
    ? <LiveClock key={start} start={start} label={outputText('processRunning')} t={t} /> : recordedTime
  if (!hasProcess && (start === undefined || endStatus !== undefined)) return null
  const toggleProcess = () => {
    if (!open) turnProcess?.setOpen(true)
    toggle()
  }
  const control = hasProcess
    ? <ProcessToggle open={open} toggle={toggleProcess}>
      {label}{endStatus === undefined ? null : ` · ${endStatus}`}
    </ProcessToggle>
    : <span className="dsh-output-process-caption">{label}</span>

  const closingStep = closed ? node.data.answerStep ?? turn.steps.at(-1)?.data.get('assistant-step')?.step ?? null : null
  const activity = hasProcess && (!closed || open) ? <TurnStageSummaries turn={node.data.turn} useChat={useChat}
    text={outputText} live={!closed} open={open} mode={summaryMode} textSize={textSize}
    closingStep={closingStep} /> : null
  return <>
    {closed ? <>{control}{activity}</> : <LiveTurnProgress folded={!!hasProcess && !open} activity={activity}
      nativeControl={hasProcess ? <ProcessToggle
        className="dsh-output-native-toggle" ariaLabel={outputText('processDetails')} open={open} toggle={toggleProcess}
      /> : null}>{control}</LiveTurnProgress>}
    {hasProcess && <style>{turnProcessStyles(node.data.turn)}</style>}
  </>
})
