import { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import type { AssistantChatData, ChatNodeStore, ChatNodeViewProps, ToolCallBlock } from '@deepseek-ai/dsh-client-ui-chat/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import { Assistant, type OutputInjected } from './Assistant.tsx'
import { ImageActivity } from './ReadImage.tsx'
import { SessionImageGallery } from './SessionImageGallery.tsx'
import { duration, LiveTurnProgress } from './LiveTurnProgress.tsx'
import { TimelineBody, TimelineChevron } from './TimelineDisclosure.tsx'
import { TurnStageSummaries } from './TurnStageSummaries.tsx'
import { usePromptUpdates, withPromptUpdates } from './prompt-updates.ts'
import { CONTINUATION_NODE } from './turn-continuations.ts'
import { activeTimelineTitle, splitTurnTimeline, createTimelineProjector, keepInCollapsedTimeline, projectTimeline, toolPhase, turnAnswerStep, type ActivityTitle, type Timeline, type TimelineSlice } from './stage-summary.ts'

type Props = ChatNodeViewProps<'turn-process' | typeof CONTINUATION_NODE> & InjectFace<OutputInjected> & { renderFactorySlot?: unknown }
type Turn = Extract<Props['node']['location'], { kind: 'turn' }>['turn']

const EMPTY_KEYS: readonly string[] = []

function chatSeatKey(key: string): string {
  const escaped = key.replace(/[^a-z0-9_-]/giu, char => '\\' + char.codePointAt(0)!.toString(16) + ' ')
  return `[data-chat-node-key="${escaped}"]`
}

/** De-duplicate the prefix. Native input and everything that follows it stay at their own seats. */
function projectedSeatStyles(turn: number, timelineId: string, prefix: TimelineSlice | undefined, kind = 'turn-process',
  updates?: ReadonlyMap<string, unknown>): string {
  const seat = `[data-chat-turn="${turn}"]`
  const control = `${seat}[data-chat-flow-kind="${kind}"]`
  const flow = `html[data-dsh-output-renderer="cards"] :is([data-slot="conversation.chat.flow"], [data-chat-flow]):has(> ${control} [data-output-timeline="${timelineId}"])`
  const group = `${flow} > ${seat}[data-chat-group-key]`
  const source = ':is([data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="tool-call"], [data-chat-flow-kind="context"], [data-chat-flow-kind="model-retry"])'
  const answer = '.dsh-output-assistant:is([data-output-conclusion], [data-output-visible-answer])'
  const keep = `${answer}, [data-tool="ask_user_question"]`
  const owned = prefix?.keys.length ? `:is(${prefix.keys.map(chatSeatKey).join(', ')})` : ''
  const prompts = updates?.size ? [...updates.keys()].map(chatSeatKey).join(', ') : ''
  const managed = owned || (prompts ? `:is(${source}, ${prompts})` : source)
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


type TimelineRenderers = Pick<ComponentProps<typeof TurnStageSummaries>, 'renderResponse' | 'renderImage' | 'renderBrowserPreview'>
type Continuation = { id: string; slice: TimelineSlice; timeline: Timeline; activity?: ActivityTitle }
type Replay = {
  closed: boolean
  open: boolean
  visited: boolean
  textSize: string
  renderers: TimelineRenderers
  segments: ReadonlyMap<string, Continuation>
  focusElapsed: () => void
}

function newReplaySource() {
  return createSnapshotStore<Replay | undefined>(undefined, { flush: 'sync' })
}

const replays = new WeakMap<ChatNodeStore, Map<number, ReturnType<typeof newReplaySource>>>()
function replaySource(nodes: ChatNodeStore, turn: number) {
  let turns = replays.get(nodes)
  if (!turns) replays.set(nodes, turns = new Map())
  let source = turns.get(turn)
  if (!source) turns.set(turn, source = newReplaySource())
  return source
}

function hasProcess(timeline: Timeline): boolean {
  return timeline.entries.some(entry => !keepInCollapsedTimeline(entry)) || timeline.system.length > 0
}

function hasMedia(timeline: Timeline): boolean {
  return timeline.entries.some(keepInCollapsedTimeline)
}

function subset<T>(values: readonly T[], slice: TimelineSlice | undefined): readonly T[] {
  return slice ? values.filter(value => slice.data.has(value)) : values
}

function ContinuationTimeline({ view, turn, continuationId }: { view: Props; turn: number; continuationId: string }) {
  const nodes = view.useChat(snapshot => snapshot.nodes)
  const source = replaySource(nodes, turn)
  const replay = useSyncExternalStore(source.subscribe, source.getSnapshot)
  const segment = replay?.segments.get(continuationId)
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (replay?.closed && !replay.open && body.current?.contains(focused)
      && !focused?.closest('[data-output-keep-visible]')) replay.focusElapsed()
  }, [replay?.closed, replay?.open, replay?.focusElapsed])
  if (!replay || !segment) return null

  const media = hasMedia(segment.timeline)
  const visible = replay.closed
    ? media || replay.open && hasProcess(segment.timeline)
    : segment.timeline.entries.length > 0 || segment.activity !== undefined
  return <section className="dsh-output-timeline" data-output-timeline={segment.id} data-output-continuation
    data-output-empty={!visible || undefined} data-output-text-size={replay.textSize}>
    <style>{projectedSeatStyles(turn, segment.id, segment.slice, CONTINUATION_NODE)}</style>
    <div className="dsh-output-timeline-body" ref={body}>
      <TimelineBody id={segment.id} open={!replay.closed || replay.open || media}>
        {(!replay.closed || replay.visited || media) && <TurnStageSummaries {...replay.renderers}
          timeline={segment.timeline} activity={segment.activity} closed={replay.closed}
          mediaOnly={replay.closed && !replay.open && media} text={view.outputText} inspectCall={view.inspectCall} />}
      </TimelineBody>
    </div>
  </section>
}

function TurnTimeline({ turn, view: props }: { turn: Turn; view: Props }) {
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
  const answerStep = node.kind === 'turn-process' ? node.data.answerStep : null
  const closingStep = closed ? turnAnswerStep(answerStep, steps.at(-1)) : null
  const updates = usePromptUpdates(nodes, keys)
  const prefix = useMemo(() => splitTurnTimeline(nodes, keys, updates),
    [nodes, keys, calls, steps, contextRows, retryRows, updates])
  const browserEnd = reason === 'error' ? 'failed' : stopped ? 'stopped' : undefined
  const project = useMemo(createTimelineProjector, [])
  const firstSteps = useMemo(() => subset(steps, prefix), [steps, prefix])
  const projected = useMemo(() => project(
    subset(calls, prefix), firstSteps, subset(contextRows, prefix), subset(retryRows, prefix),
    closingStep, !closed && !prefix, browserEnd ?? (!closed && prefix ? 'stopped' : undefined),
  ), [project, calls, firstSteps, contextRows, retryRows, closingStep, closed, prefix, browserEnd])
  const timeline = useMemo(() => closed
    ? withPromptUpdates(projected, nodes, prefix?.keys ?? keys, updates, t)
    : projected, [closed, projected, nodes, prefix, keys, updates, t])
  const activity = !closed && !prefix ? activeTimelineTitle(timeline, firstSteps.at(-1), outputText) : undefined
  const [replayOpen, setReplayOpen] = useState(false)
  const [mounted, setMounted] = useState(!closed)
  const bodyId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const focusElapsed = useCallback(() => button.current?.focus({ preventScroll: true }), [])
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (closed && !replayOpen && body.current?.contains(focused)
      && !focused?.closest('[data-output-keep-visible]')) focusElapsed()
  }, [closed, replayOpen, focusElapsed])

  const css = useMemo(() => projectedSeatStyles(id, bodyId, prefix, 'turn-process', prefix ? undefined : updates),
    [id, bodyId, prefix, updates])
  const start = turn.start?.time
  const media = hasMedia(timeline)
  const elapsed = start === undefined || turn.end === undefined ? undefined : Math.max(1000, turn.end.time - start)
  const label = elapsed === undefined ? outputText('processDetails') : `${outputText('processElapsed')} ${duration(elapsed, t)}`
  const endStatus = stopped ? outputText('stopped') : reason === 'error' ? outputText('processFailed') : undefined
  const caption = endStatus ? `${label} · ${endStatus}` : label
  const renderers = useMemo((): TimelineRenderers => {
    const gallery = { loadImage, renderFactorySlot, renderMessageImages }
    return {
      renderBrowserPreview: attachment => <SessionImageGallery {...gallery}
        images={[{ attachment }]} fallback={<span className="dsh-output-image-detail">{outputText('imagesUnavailable')}</span>} />,
      renderImage: (call, strip) => <ImageActivity {...gallery} strip={strip} callId={call.callId} t={outputText}
        cardMode={closed ? 'compact' : 'expanded'} toolName={call.name} phase={toolPhase(call)} block={call} />,
      renderResponse: assistant => <Assistant {...props} inTimeline groupPart="response"
        node={{ ...node, kind: 'assistant-step', data: assistant }} />,
    }
  }, [props, node, closed, loadImage, outputText, renderFactorySlot, renderMessageImages])

  const segments = useMemo(() => {
    const sections = new Map<string, Continuation>()
    for (const [key, slice] of prefix?.continuations ?? []) {
      const live = !closed && prefix?.activeAnchor === key
      const assistants = subset(steps, slice)
      const segment = projectTimeline(subset(calls, slice), assistants, subset(contextRows, slice), subset(retryRows, slice),
        closingStep, live, browserEnd ?? (!closed && !live ? 'stopped' : undefined))
      sections.set(key, { id: bodyId + '-' + (sections.size + 1), slice,
        timeline: closed ? withPromptUpdates(segment, nodes, slice.keys, updates, t) : segment,
        activity: live ? activeTimelineTitle(segment, assistants.at(-1), outputText) : undefined })
    }
    return sections
  }, [prefix, bodyId, calls, steps, contextRows, retryRows, closingStep, closed, browserEnd, outputText, nodes, updates, t])
  const source = segments.size > 0 ? replaySource(nodes, id) : undefined
  useLayoutEffect(() => () => source?.set(undefined), [source])
  useLayoutEffect(() => {
    source?.set({ segments, closed, open: replayOpen, visited: mounted, textSize, renderers, focusElapsed })
  }, [source, segments, closed, replayOpen, mounted, textSize, renderers, focusElapsed])

  const canReplay = hasProcess(timeline) || [...segments.values()].some(segment => hasProcess(segment.timeline))
  const controls = [bodyId, ...[...segments.values()].map(segment => segment.id)].join(' ')
  return <section className="dsh-output-timeline" data-output-timeline={bodyId} data-output-text-size={textSize}>
    <style>{css}</style>
    {closed && (canReplay
      ? <ProcessToggle buttonRef={button} bodyId={controls} open={replayOpen} toggle={() => {
        setMounted(true)
        setReplayOpen(!replayOpen)
      }}>{caption}</ProcessToggle>
      : elapsed !== undefined && <span className="dsh-output-process-caption">{caption}</span>)}
    {!closed && <LiveTurnProgress start={start} text={outputText} t={t} />}
    <div className="dsh-output-timeline-body" ref={body}>
      <TimelineBody id={bodyId} open={!closed || replayOpen || media}>
        {(!closed || mounted || media) && <TurnStageSummaries {...renderers} timeline={timeline} activity={activity}
          closed={closed} mediaOnly={closed && !replayOpen && media} text={outputText} inspectCall={props.inspectCall} />}
      </TimelineBody>
    </div>
  </section>
}

export const TurnProcess = memo(function TurnProcess(props: Props) {
  const layout = props.useOutputPreferences(state => state.value.layout)
  const { location } = props.node
  const turn = location.kind === 'turn' || location.kind === 'step' ? location.turn : undefined
  if (layout !== 'cards' || !turn) return null
  return props.node.kind === CONTINUATION_NODE
    ? <ContinuationTimeline key={props.node.data.continuationId} continuationId={props.node.data.continuationId}
      view={props} turn={turn.turn} />
    : <TurnTimeline key={`${props.sessionId}:${props.node.data.turn}`} view={props} turn={turn} />
})
