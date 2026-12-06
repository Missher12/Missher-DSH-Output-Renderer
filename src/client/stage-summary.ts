import type { AssistantChatData, ChatNode, ToolCallBlock, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { PROGRESS_TOOL, reportedProgress } from '../progress-report.ts'
import type { OutputKey, Translate } from './locales.ts'

type ContextData = ChatNode<'context'>['data']
type RetryData = ChatNode<'model-retry'>['data']

export type ActivityFamily = 'read' | 'find' | 'command' | 'edit' | 'web' | 'browse' | 'other'
export type TimelineEntry =
  | { kind: 'note'; id: string; text: string; running?: boolean }
  | { kind: 'response'; id: string; assistant: AssistantChatData }
  | { kind: 'group'; id: string; calls: ToolCallBlock[] }
  | { kind: 'image' | 'question' | 'error'; id: string; call: ToolCallBlock }
  | { kind: 'retry'; id: string }

export type SystemEntry = { id: string; label: 'context' | 'thinking'; name?: string; text: string }
export type Timeline = { entries: TimelineEntry[]; system: SystemEntry[] }

export function publicProgress(assistant: AssistantChatData | undefined): string | undefined {
  const text = assistant?.blocks.flatMap(block => block.kind === 'text' && block.text.trim() ? [block.text.trim()] : [])
    .join('\n\n')
  return text || undefined
}

export function toolPhase(call: ToolCallBlock) {
  return 'kind' in call ? 'result' : call.phase
}

export function toolFailed(call: ToolCallBlock): call is ToolResultNode {
  return 'kind' in call && (call.isError || call.error?.code === 'interrupted'
    || (call.meta as { stopped?: unknown } | undefined)?.stopped === true)
}

export function toolArgs(call: ToolCallBlock): string | undefined {
  return 'kind' in call ? call.call?.argsRaw : call.phase === 'start' ? call.argsRaw : undefined
}

export function activityFamily(name: string): ActivityFamily {
  switch (name) {
    case 'read': return 'read'
    case 'grep':
    case 'glob': return 'find'
    case 'bash':
    case 'pwsh': return 'command'
    case 'edit':
    case 'write':
    case 'apply_patch': return 'edit'
    case 'web_search': return 'web'
    case 'web_fetch': return 'browse'
    default: return 'other'
  }
}

const familyActions: Record<ActivityFamily, OutputKey> = {
  read: 'activityReadFile', find: 'activitySearchFiles', command: 'activityRunCommand',
  edit: 'activityEditFile', web: 'activitySearchWeb', browse: 'activityReadWeb', other: 'activityCallTool',
}

function argument(call: ToolCallBlock, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = call.args?.textPrefix?.(key, 512)
    if (value?.trim()) return value.trim()
  }
}

export function toolAction(call: ToolCallBlock): OutputKey {
  if (call.name === 'read_image') return 'activityViewImage'
  if (call.name === 'ask_user_question') return 'activityAskQuestion'
  return familyActions[activityFamily(call.name)]
}

export function toolDetail(call: ToolCallBlock): string | undefined {
  if (call.name === 'read_image') return argument(call, 'file_path', 'path')
  switch (activityFamily(call.name)) {
    case 'read':
    case 'edit': return argument(call, 'file_path', 'path')
    case 'find': return argument(call, 'pattern', 'path')
    case 'command': return argument(call, 'description', 'command')
    case 'web': {
      const queries: unknown = call.args?.value?.('queries')
      if (Array.isArray(queries)) return queries.filter((query): query is string => typeof query === 'string').join(' · ')
      return argument(call, 'query')
    }
    case 'browse': return argument(call, 'url')
    case 'other': return call.name || undefined
  }
}

const groupLabels: Record<ActivityFamily, readonly [OutputKey, OutputKey]> = {
  read: ['groupReadOne', 'groupRead'], find: ['groupFindOne', 'groupFind'], command: ['groupCommandOne', 'groupCommand'],
  edit: ['groupEditOne', 'groupEdit'], web: ['webSearchDone', 'groupWeb'], browse: ['groupBrowseOne', 'groupBrowse'],
  other: ['groupOtherOne', 'groupOther'],
}

export function activityGroupLabel(calls: readonly ToolCallBlock[], t: Translate): string {
  const counts = new Map<ActivityFamily, number>()
  for (const call of calls) {
    if (toolPhase(call) !== 'result') continue
    const family = activityFamily(call.name)
    counts.set(family, (counts.get(family) ?? 0) + 1)
  }
  if (!counts.size) return t('activityRunning').replace('{action}', t(toolAction(calls[0]!)))
  return [...counts].map(([family, count]) => t(groupLabels[family][count === 1 ? 0 : 1])
    .replace('{count}', String(count))).join(t('summaryActionSeparator'))
}

function textParts(content: readonly unknown[] | undefined): string {
  return (content ?? []).flatMap(part => typeof part === 'object' && part !== null && 'type' in part
    && part.type === 'text' && 'text' in part && typeof part.text === 'string' ? [part.text] : []).join('\n\n')
}

export function toolResultText(call: ToolCallBlock): string {
  return 'kind' in call ? call.error?.reason || textParts(call.content) : ''
}

type TimelineEvent = { time: number; seq: number; entry: Exclude<TimelineEntry, { kind: 'group' }> | ToolCallBlock }

function addTool(events: TimelineEvent[], call: ToolCallBlock) {
  const result = 'kind' in call
  const position = { time: result ? call.callTime ?? call.time : call.time, seq: result ? call.seq : 0 }
  const id = `tool:${call.callId}`
  if (call.name === PROGRESS_TOOL) {
    const text = result ? reportedProgress(call) : undefined
    if (text) events.push({ ...position, entry: { kind: 'note', id, text } })
  } else if (call.name === 'read_image') {
    events.push({ ...position, entry: { kind: 'image', id, call } })
  } else if (call.name === 'ask_user_question') {
    events.push({ ...position, entry: { kind: 'question', id, call } })
  } else if (toolFailed(call)) {
    events.push({ ...position, entry: { kind: 'error', id, call } })
  } else {
    events.push({ ...position, entry: call })
  }
  for (const child of call.subCalls ?? []) addTool(events, child)
}

/** Activity runs span hidden context and reasoning. Public prose and dedicated rows end the run. */
export function projectTimeline(tools: readonly ToolChatData[], assistants: readonly AssistantChatData[],
  contexts: readonly ContextData[], retries: readonly RetryData[], closingStep: number | null, live: boolean): Timeline {
  const events: TimelineEvent[] = []
  const system: { time: number; entry: SystemEntry }[] = []
  for (const context of contexts) {
    const producer = context.producer as { name?: string } | undefined
    system.push({ time: context.time, entry: {
      id: `context:${context.seq}`, label: 'context', name: producer?.name, text: textParts(context.content),
    } })
  }
  for (const assistant of assistants) {
    const id = `step:${assistant.step}`
    const reasoning = assistant.blocks.flatMap(block => block.kind === 'reasoning' && block.text.trim() ? [block.text] : [])
    if (reasoning.length) system.push({ time: assistant.time, entry: { id, label: 'thinking', text: reasoning.join('\n\n') } })
    if (assistant.step === closingStep) continue
    const text = publicProgress(assistant)
    const rich = assistant.blocks.some(block => block.kind !== 'text' && block.kind !== 'reasoning' && block.kind !== 'tool-call')
    const ongoingReply = live && assistant === assistants.at(-1) && !assistant.blocks.some(block => block.kind === 'tool-call')
    const position = { time: assistant.time, seq: assistant.finalNode?.seq ?? -1 }
    if (rich || ongoingReply && text) events.push({ ...position, entry: { kind: 'response', id, assistant } })
    else if (text) events.push({ ...position, entry: { kind: 'note', id, text, running: assistant.status === 'running' } })
  }
  for (const { root } of tools) addTool(events, root)
  for (const { current } of retries) {
    const { time, seq } = current
    events.push({ time, seq, entry: { kind: 'retry', id: `retry:${seq}` } })
  }
  events.sort((a, b) => a.time - b.time || a.seq - b.seq)
  const entries: TimelineEntry[] = []
  for (const { entry } of events) {
    if ('id' in entry) {
      entries.push(entry)
    } else {
      const previous = entries.at(-1)
      if (previous?.kind === 'group') previous.calls.push(entry)
      else entries.push({ kind: 'group', id: `group:${entry.callId}`, calls: [entry] })
    }
  }
  return { entries, system: system.sort((a, b) => a.time - b.time).map(({ entry }) => entry) }
}

export function liveToolActivity(tools: readonly ToolChatData[], assistant: AssistantChatData | undefined, t: Translate): string {
  const current = tools.findLast(({ root }) => !('kind' in root) && root.name !== PROGRESS_TOOL)?.root
  if (!current) return t(assistant?.blocks.at(-1)?.kind === 'text' ? 'activityWriting' : 'thinkingRunning')
  const action = t(current.name === 'ask_user_question' ? 'waitingForAnswer' : current.phase === 'preparing'
    ? 'activityPreparing' : 'activityRunning').replace('{action}', t(toolAction(current)))
  const detail = current.name === 'ask_user_question' ? undefined : toolDetail(current)?.split(/\r?\n/u, 1)[0]
  return detail ? `${action} · ${detail}` : action
}

export function turnAnswerStep(answerStep: number | null | undefined, last: AssistantChatData | undefined): number | null {
  if (answerStep != null) return answerStep
  return last?.blocks.some(block => block.kind === 'text' ? block.text.trim()
    : block.kind !== 'tool-call' && block.kind !== 'reasoning') ? last.step : null
}
