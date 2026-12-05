import type { AssistantChatData, ToolCallBlock, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { OutputKey, Translate } from './locales.ts'
import { imageCountLabel, readImageAttachments } from './read-image.ts'
import { PROGRESS_TOOL, reportedProgress } from '../progress-report.ts'

export interface StageSummary {
  id: string
  text: string
  /** Public assistant summaries already have their native reply seat. */
  afterCallId?: string
}

const FIRST_BATCH_SIZE = 3
const NEXT_BATCH_SIZE = 6
const SUMMARY_GAP_MS = 16_000
const FIXED_SUMMARIES_PER_STRETCH = 3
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
      return { action: 'activityReadFile', detail: fileName() }
    case 'read_image':
      return { action: 'activityViewImage', detail: fileName() }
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
  t: Translate, includeFinished: boolean): string | undefined {
  const current = tools.findLast(({ root }) => !('kind' in root) && root.name !== PROGRESS_TOOL)?.root
  if (!current && assistant?.status === 'running' && assistant.blocks.at(-1)?.kind === 'reasoning') {
    return t('thinkingRunning')
  }
  const call = current ?? (includeFinished ? tools.findLast(({ root }) => root.name !== PROGRESS_TOOL)?.root : undefined)
  if (!call) return
  const { action, detail } = toolSummary(call)
  if ('kind' in call && call.name === 'read_image' && !call.isError && readImageAttachments(call).length === 0) return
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

function failedResult(call: ToolResultNode): boolean {
  const meta = call.meta as { stopped?: unknown } | undefined
  return call.isError || call.error?.code === 'interrupted' || meta?.stopped === true
}

function describeResults(calls: readonly ToolResultNode[], t: Translate): string | undefined {
  const completed = calls.filter(call => !failedResult(call))
  const failed = calls.length - completed.length
  const sources = completed.map(searchCount).filter((count): count is number => count !== undefined)
  const images = completed.filter(call => call.name === 'read_image').flatMap(readImageAttachments).length
  const actions = completed.map(call => toolSummary(call).action)
  const counts: readonly [OutputKey, number][] = [
    ['summaryEdits', actions.filter(action => action === 'activityEditFile').length],
    ['summaryReads', actions.filter(action => action === 'activityReadFile').length],
    ['summaryCommands', actions.filter(action => action === 'activityRunCommand').length],
  ]
  const work = images ? [t('summaryImages').replace('{images}', () => imageCountLabel(images, t))] : []
  for (const [key, count] of counts) {
    if (count) work.push(t(key).replace('{count}', String(count)))
  }
  const summary: string[] = []
  if (work.length) summary.push(t('summaryStage').replace('{actions}', () => work.join(t('summaryActionSeparator'))))
  if (sources.length) {
    const total = sources.reduce((sum, count) => sum + count, 0)
    summary.push(total ? t('summarySources').replace('{count}', String(total)) : t('summaryNoSources'))
  }
  if (failed) summary.push(t('summaryFailures').replace('{count}', String(failed)))
  return summary.length ? summary.join(t('summarySeparator')) : undefined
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
    if (!('kind' in root) || root.name === 'ask_user_question') continue
    if (root.name === PROGRESS_TOOL) {
      const text = reportedProgress(root)
      if (text) events.push({ time: root.time, summary: { id: `report:${root.callId}`, text } })
    } else events.push({ time: root.time, call: root, index })
  }
  events.sort((left, right) => left.time - right.time)

  const summaries: StageSummary[] = []
  let batch: ToolResultNode[] = []
  let lastMilestone = -Infinity
  let published = 0
  // Parallel calls can finish out of order. Keep milestones moving forward through the native rows.
  let anchor = -1
  const flush = () => {
    const text = describeResults(batch, t)
    if (text) {
      summaries.push({ id: `tool:${batch[0]!.callId}`, text, afterCallId: tools[anchor]!.root.callId })
      lastMilestone = batch.at(-1)!.time
      published++
    }
    batch = []
  }
  const hasRemainder = () => batch.length >= FIRST_BATCH_SIZE || batch.length >= 2 && batch.some(failedResult)
  for (const event of events) {
    if ('summary' in event) {
      if (published >= FIXED_SUMMARIES_PER_STRETCH && hasRemainder()) flush()
      summaries.push(event.summary)
      batch = []
      published = 0
      lastMilestone = event.time
      continue
    }
    batch.push(event.call)
    anchor = Math.max(anchor, event.index)
    const batchSize = published === 0 ? FIRST_BATCH_SIZE : NEXT_BATCH_SIZE
    const batchReady = batch.length >= batchSize
      || batch.length >= FIRST_BATCH_SIZE && event.time - batch[0]!.time >= SUMMARY_GAP_MS
    if (published < FIXED_SUMMARIES_PER_STRETCH && batchReady && event.time - lastMilestone >= SUMMARY_GAP_MS) flush()
  }
  // A long uninterrupted run adds to one final note until the next public update.
  if ((closed || published >= FIXED_SUMMARIES_PER_STRETCH) && hasRemainder()) flush()
  return summaries
}
