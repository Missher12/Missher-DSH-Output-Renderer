import type { AssistantChatData, ToolCallBlock, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { OutputKey, Translate } from './locales.ts'

export interface StageSummary {
  id: string
  text: string
  /** Public assistant summaries already have their native reply seat. */
  afterCallId?: string
}

const CALLS_PER_SUMMARY = 3
const MILESTONE_GAP_MS = 6000
const PUBLIC_TEXT_LIMIT = 420

function shortened(value: string, limit: number): string {
  const line = value.trim().split(/\r?\n/u, 1)[0] ?? ''
  const chars = Array.from(line.slice(0, 2 * (limit + 1)))
  return chars.length > limit ? `${chars.slice(0, limit).join('')}…` : chars.join('')
}

/** Short, public tool-step prose can move into a summary without losing rich reply content. */
export function publicProgress(assistant: AssistantChatData | undefined): string | undefined {
  if (assistant?.status !== 'settled' || !assistant.blocks.some(block => block.kind === 'tool-call')) return
  const lines: string[] = []
  for (const block of assistant.blocks) {
    if (block.kind === 'text') {
      if (block.text.trim()) lines.push(block.text.trim())
    } else if (block.kind !== 'reasoning' && block.kind !== 'tool-call') return
  }
  const text = lines.join('\n\n')
  // Markdown with links, code blocks, tables, or headings belongs in the full renderer.
  if (!text || text.length > PUBLIC_TEXT_LIMIT || /(?:https?:\/\/|\]\(|^`{3}|^[>#|])/mu.test(text)) return
  return text
}

type ToolSummary = { action: OutputKey; detail?: string }

function toolSummary(call: ToolCallBlock): ToolSummary {
  const argument = (key: string) => call.args?.textPrefix?.(key, 512)
  const fileName = () => (argument('file_path') ?? argument('path'))?.split(/[\\/]/u).at(-1)
  switch (call.name) {
    case 'read':
    case 'read_image':
      return { action: 'activityReadFile', detail: fileName() }
    case 'grep':
    case 'glob':
      return { action: 'activitySearchFiles', detail: argument('pattern') }
    case 'web_search': {
      const queries = call.args?.value?.('queries')
      const query = Array.isArray(queries) ? queries.find((value): value is string =>
        typeof value === 'string' && value.trim() !== '') : undefined
      return { action: 'activitySearchWeb', detail: query ?? argument('query') }
    }
    case 'web_fetch':
      return { action: 'activityReadWeb' }
    case 'bash':
    case 'pwsh':
      return { action: 'activityRunCommand', detail: argument('description') }
    case 'edit':
    case 'write':
    case 'apply_patch':
      return { action: 'activityEditFile', detail: fileName() }
    default:
      return { action: 'activityCallTool', detail: call.name }
  }
}

export function liveToolActivity(tools: readonly ToolChatData[], assistant: AssistantChatData | undefined,
  t: Translate): string | undefined {
  const current = tools.findLast(({ root }) => !('kind' in root))?.root
  if (!current && assistant?.status === 'running' && assistant.blocks.at(-1)?.kind === 'reasoning') {
    return t('thinkingRunning')
  }
  const call = current ?? tools.at(-1)?.root
  if (!call) return
  const { action, detail } = toolSummary(call)
  const stage = 'kind' in call ? call.isError ? 'activityFailed' : 'activityDone'
    : call.phase === 'preparing' ? 'activityPreparing' : 'activityRunning'
  const label = t(stage).replace('{action}', t(action))
  return shortened(detail?.trim() ? `${label} · ${detail.trim()}` : label, 88)
}

function searchCount(call: ToolResultNode): number | undefined {
  if (call.name !== 'web_search' || call.isError) return
  const meta = call.meta as { sources?: unknown } | undefined
  if (Array.isArray(meta?.sources)) return meta.sources.length
}

function describeResults(calls: readonly ToolResultNode[], t: Translate): string {
  const completed = calls.filter(call => !call.isError)
  const failed = calls.length - completed.length
  const search = completed.findLast(call => searchCount(call) !== undefined)
  const items = completed.map(toolSummary)
  const reads = [...new Set(items.filter(item => item.action === 'activityReadFile')
    .map(item => item.detail).filter((value): value is string => !!value))].slice(-2)
  const edits = [...new Set(items.filter(item => item.action === 'activityEditFile')
    .map(item => item.detail).filter((value): value is string => !!value))].slice(-2)
  const command = items.findLast(item => item.action === 'activityRunCommand' && item.detail)?.detail
  const fragments: string[] = []
  if (search) {
    const sources = searchCount(search)!
    fragments.push(sources ? t('summarySources').replace('{count}', String(sources)) : t('summaryNoSources'))
  }
  const names = (files: readonly string[]) => files.map(name => shortened(name, 44)).join(t('summaryNameSeparator'))
  if (reads.length) fragments.push(t('summaryReads').replace('{names}', () => names(reads)))
  if (edits.length) fragments.push(t('summaryEdits').replace('{names}', () => names(edits)))
  if (command) fragments.push(t('summaryCommand').replace('{name}', () => shortened(command, 50)))
  if (!fragments.length && completed.length) fragments.push(t('summaryActions').replace('{count}', String(completed.length)))
  return failed
    ? [...fragments.slice(0, 1), t('summaryFailures').replace('{count}', String(failed))].join(t('summarySeparator'))
    : fragments.slice(0, 2).join(t('summarySeparator'))
}

type StageEvent = { time: number; summary: StageSummary } | { time: number; call: ToolResultNode; index: number }

/** Rebuild the same milestones from live or loaded history without writing conversation data. */
export function stageSummaries(tools: readonly ToolChatData[], assistants: readonly AssistantChatData[],
  closed: boolean, closingStep: number | null, t: Translate): StageSummary[] {
  const events: StageEvent[] = []
  for (const assistant of assistants) {
    if (assistant.step === closingStep) continue
    const text = publicProgress(assistant)
    if (text) events.push({ time: assistant.time, summary: { id: `assistant:${assistant.step}`, text } })
  }
  for (const [index, { root }] of tools.entries()) {
    if ('kind' in root && root.name !== 'ask_user_question') events.push({ time: root.time, call: root, index })
  }
  events.sort((left, right) => left.time - right.time)

  const summaries: StageSummary[] = []
  let batch: ToolResultNode[] = []
  let lastMilestone = -Infinity
  // Parallel calls can finish out of order. Keep milestones moving forward through the native rows.
  let anchor = -1
  const flush = (time: number) => {
    const last = batch.at(-1)!
    const text = describeResults(batch, t)
    if (summaries.at(-1)?.text !== text) {
      summaries.push({ id: `tool:${last.callId}`, text, afterCallId: tools[anchor]!.root.callId })
    }
    lastMilestone = time
    batch = []
  }
  for (const event of events) {
    if ('summary' in event) {
      summaries.push(event.summary)
      lastMilestone = event.time
      batch = []
      continue
    }
    batch.push(event.call)
    anchor = Math.max(anchor, event.index)
    const meaningful = searchCount(event.call) !== undefined
      || batch.length >= 2 && event.time - batch[0]!.time >= MILESTONE_GAP_MS
    if (batch.length >= CALLS_PER_SUMMARY || meaningful && event.time - lastMilestone >= MILESTONE_GAP_MS) {
      flush(event.time)
    }
  }
  if (closed && batch.length >= 2) flush(batch.at(-1)!.time)
  return summaries
}
