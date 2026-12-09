import type { Context } from '@deepseek-ai/cordis'
import type { ChatNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { PreferencesController } from './settings.ts'

export const CONTINUATION_NODE = 'output-renderer-continuation'
export type ContinuationChatData = { readonly turn: number; readonly continuationId: string }

declare module '@deepseek-ai/dsh-client-ui-chat/client' {
  interface ChatNodeDataMap {
    [CONTINUATION_NODE]: ContinuationChatData
  }
}

type InteractionEvent = {
  readonly type: string
  readonly seq: number
  readonly surfaceOp?: string
  readonly data: {
    readonly source?: { readonly kind?: string }
    readonly name?: string
    readonly turn?: number
    readonly step?: number
    readonly chunk?: { readonly type: string; readonly index?: number }
    readonly message?: { readonly isError?: boolean; readonly content?: readonly ResultPart[] }
  }
}
type ResultPart = { readonly type: string; readonly text?: string }
type InteractionMatch = {
  readonly event: InteractionEvent
  readonly location: ChatNode<'turn-process'>['location']
}
type InteractionReader = {
  previous(kind: string): { matches: readonly InteractionMatch[] } | undefined
}

function startAt(id: string | number) {
  return { id: String(id), role: 'start' as const }
}

function questionStart(event: InteractionEvent) {
  return event.data.name === 'ask_user_question' ? startAt(event.seq) : null
}

function questionAnswer(event: InteractionEvent) {
  if (event.surfaceOp === 'replace' || event.data.message?.isError) return null
  const content = event.data.message?.content
  const text = content?.[0]?.text
  // The native question reply is positioned at the result carrying its answer batch.
  return content?.length === 1 && content[0]?.type === 'text'
    && text?.trimStart().startsWith('{') && text.includes('"answers"') ? startAt(event.seq) : null
}

function assistantStep(event: InteractionEvent) {
  const { turn, step, chunk } = event.data
  if (turn === undefined || step === undefined || step <= 1 || event.surfaceOp === 'replace') return null
  if (event.type === 'assistant/live-chunk' && !(chunk?.type === 'block-start' && chunk.index === 0)) return null
  return startAt('assistant:' + turn + ':' + step)
}

/** Publish a regular Chat seat immediately after a native interaction. */
export const continuationDefinition = {
  kind: CONTINUATION_NODE,
  target: 'chat',
  match: {
    'user/message': (event: InteractionEvent) => event.surfaceOp !== 'replace'
      && event.data.source?.kind === 'user' ? startAt(event.seq) : null,
    'tool/call': questionStart,
    'tool/ptc-dispatch-start': questionStart,
    'tool/ptc-dispatch': questionStart,
    'tool/result': questionAnswer,
    'assistant/live-chunk': assistantStep,
    'assistant/message': assistantStep,
  },
  start: (_context: unknown, match: InteractionMatch, reader: InteractionReader): number | null => {
    if (!match.event.type.startsWith('assistant/')) return match.event.seq
    // A late reply owns its event on the Chat target. On the first Assistant
    // block after it, reuse the native reply's anchor without claiming its event.
    const reply = reader.previous('user-question-reply')?.matches[0]
    const location = match.location
    if (location.kind !== 'step' || reply?.location.kind !== 'step'
      || reply.location.turn.turn !== location.turn.turn || reply.location.step.step !== location.step.step) return null
    return reply.event.seq
  },
  update: (context: { readonly state: number | null }) => context.state,
  buildViewNode: (context: { readonly key: string; readonly id: string; readonly start?: InteractionMatch;
    readonly state?: number | null }) => {
    const start = context.start
    const location = start?.location
    if (context.state == null || !start || !location || (location.kind !== 'step' && location.kind !== 'turn')) return null
    if (start.event.type === 'user/message' && location.kind === 'step' && location.step.step === 1) return null
    return {
      key: context.key, id: context.id, kind: CONTINUATION_NODE, target: 'chat',
      anchorSeq: context.state + 0.01, location, groupTree: 'turn', visibility: 'visible',
      data: { turn: location.turn.turn, continuationId: context.id },
    }
  },
}

export function registerTurnContinuations(ctx: Context, store: PreferencesController['store'],
  registerSeat: () => () => void): (() => void)[] {
  const conversation = (typeof ctx.get === 'function' ? ctx.get('uiConversation') : undefined) as {
    events?: { register(definition: typeof continuationDefinition): () => void }
  } | undefined
  const events = conversation?.events
  if (typeof events?.register !== 'function') return []
  const disposeSeat = registerSeat()
  let disposeDefinition: (() => void) | undefined
  const syncLayout = () => {
    if (store.getSnapshot().value.layout === 'cards') {
      disposeDefinition ??= events.register(continuationDefinition)
    } else if (disposeDefinition) {
      disposeDefinition()
      disposeDefinition = undefined
    }
  }
  syncLayout()
  const stop = store.subscribe(syncLayout)
  return [() => { stop(); disposeDefinition?.() }, disposeSeat]
}
