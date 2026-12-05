import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { ChatNode, ChatNodeStore, UseChat } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { Preferences } from '../preferences.ts'
import type { Translate } from './locales.ts'
import { liveToolActivity, stageSummaries, type StageSummary } from './stage-summary.ts'

const ACTIVITY_INTERVAL_MS = 900
const FLOW = '[data-slot="conversation.chat.flow"], [data-chat-flow]'
type InlineSummary = StageSummary & { afterCallId: string }

/** Keep only the latest announcement when the host publishes a burst of events. */
function useActivityNote(activity: string | undefined): string | undefined {
  const [note, setNote] = useState(activity)
  const pending = useRef(activity)
  const lastPublished = useRef(Date.now())
  const timeout = useRef<number | undefined>(undefined)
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

function useToolSeats(marker: RefObject<HTMLDivElement>, turn: number, nodes: ChatNodeStore,
  summaries: readonly InlineSummary[]) {
  const [seats, setSeats] = useState<ReadonlyMap<string, HTMLElement>>(new Map())

  useLayoutEffect(() => {
    const flow = marker.current?.closest(FLOW)
    if (!flow || !summaries.length) return
    const pending = new Set(summaries.map(summary => summary.afterCallId))
    const update = () => {
      const targets = new Map<string, HTMLElement>()
      for (const seat of flow.querySelectorAll<HTMLElement>('[data-chat-flow-kind="tool-call"][data-chat-turn="' + turn + '"]')) {
        const node = nodes.get(seat.dataset.chatNodeKey ?? '') as ChatNode | undefined
        if (node?.kind !== 'tool-call') continue
        const id = node.data.root.callId
        if (pending.has(id)) targets.set(id, seat)
      }
      setSeats(current => current.size === targets.size && [...targets].every(([id, seat]) => current.get(id) === seat)
        ? current : targets)
      return targets.size === pending.size
    }
    if (update()) return

    // A native group can mount its children after opening. Ignore streamed text and our portals.
    const observer = new MutationObserver(records => {
      const mountedTool = records.some(record => [...record.addedNodes].some(node => node instanceof Element
        && (node.matches('[data-chat-flow-kind="tool-call"]') || node.querySelector('[data-chat-flow-kind="tool-call"]'))))
      if (mountedTool && update()) observer.disconnect()
    })
    observer.observe(flow, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [marker, nodes, summaries, turn])

  return seats
}

const NO_INLINE_SUMMARIES: readonly InlineSummary[] = []

type Props = {
  turn: number
  useChat: UseChat
  text: Translate
  open: boolean
  live: boolean
  closingStep: number | null
  mode: Preferences['summaryMode']
  textSize: Preferences['textSize']
}

/** Project the same summaries into each layout and leave the native tool rows in place. */
export function TurnStageSummaries({ turn, useChat, text, open, live, closingStep, mode, textSize }: Props) {
  const nodes = useChat(snapshot => snapshot.nodes)
  const toolSource = nodes.turnDataSource(turn, 'tool-call')
  const assistantSource = nodes.turnDataSource(turn, 'assistant-step')
  const tools = useSyncExternalStore(toolSource.subscribe, toolSource.getSnapshot)
  const assistants = useSyncExternalStore(assistantSource.subscribe, assistantSource.getSnapshot)
  const summaries = useMemo(() => stageSummaries(tools, assistants, !live, closingStep, text), [tools, assistants, live, closingStep, text])
  const latest = summaries.at(-1)
  const inline = useMemo(() => mode === 'along' && open
    ? summaries.filter((summary): summary is InlineSummary => summary.afterCallId !== undefined)
    : NO_INLINE_SUMMARIES, [mode, open, summaries])
  const marker = useRef<HTMLDivElement>(null)
  const toolSeats = useToolSeats(marker, turn, nodes, inline)
  const activity = live ? liveToolActivity(tools, assistants.at(-1), text, !latest) : undefined
  const note = useActivityNote(activity)
  const status = note && note === activity
    ? <div className="dsh-output-live-note" role={latest ? undefined : 'status'}><span key={note}>{note}</span></div> : null
  const paragraph = (summary: StageSummary, className = 'dsh-output-summary') => <p
    key={summary.id} className={className} data-output-text-size={textSize}
    data-output-summary-source={summary.afterCallId === undefined ? 'assistant' : 'tool'}
    data-output-summary-new={live && summary === latest || undefined}>{summary.text}</p>

  if (mode === 'along' && open) {
    const missing = inline.filter(summary => !toolSeats.get(summary.afterCallId)?.isConnected)
    return <>
      <div ref={marker} hidden />
      {inline.map(summary => {
        const seat = toolSeats.get(summary.afterCallId)
        return seat?.isConnected ? createPortal(paragraph(summary, 'dsh-output-summary dsh-output-summary-inline'), seat, summary.id) : null
      })}
      {missing.length > 0 && <div className="dsh-output-summary-panel">{missing.map(summary => paragraph(summary))}</div>}
    </>
  }

  if (!latest) return status
  const visible = mode === 'recap' ? summaries : [latest]
  return <>
    <div className="dsh-output-summary-panel" data-summary-view={mode} data-output-summary-live={live || undefined}>
      {visible.map(summary => paragraph(summary))}
    </div>
    {status}
    {live && <div className="dsh-output-sr-only" role="status">{latest.text}</div>}
  </>
}
