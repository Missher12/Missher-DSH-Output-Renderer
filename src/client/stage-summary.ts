import type { AssistantChatData, ChatNode, ChatNodeStore, ToolCallBlock, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { CONTINUATION_NODE, type ContinuationChatData } from './turn-continuations.ts'
import { PROGRESS_TOOL, reportedProgress } from '../progress-report.ts'
import type { OutputKey, Translate } from './locales.ts'
import { browserScreenshotOutput, declaredScreenshotPaths, hasBrowserScreenshotPath, isBrowserCommand, readBrowserReceipt } from './browser-receipt.ts'
import { imageResultText, readImageAttachments, type Attachment } from './read-image.ts'
import { sessionActivity, sessionResultLabel } from './session-activity.ts'
import { readWebSearch } from './websearch.ts'

type ContextData = ChatNode<'context'>['data']
type RetryData = ChatNode<'model-retry'>['data']

type ActivityFamily = 'read' | 'find' | 'command' | 'edit' | 'web' | 'browse' | 'session' | 'other'
export type ActivitySymbol = ActivityFamily | 'send' | 'wait'
type BrowserEndState = 'finished' | 'failed' | 'stopped'
type BrowserEntry = {
  kind: 'browser'; id: string; state: 'running' | BrowserEndState
  callId: string; action?: string; preview?: Attachment
}
type BrowserCapture = { owner: BrowserEntry; order: number }
const IMAGE_STRIP_MIN = 4
type ImageEntry = { kind: 'image'; id: string; call: ToolCallBlock; strip?: Attachment[] }
export type TimelineEntry =
  | BrowserEntry
  | { kind: 'note'; id: string; text: string; running?: boolean }
  | { kind: 'response'; id: string; assistant: AssistantChatData }
  | { kind: 'group'; id: string; calls: ToolCallBlock[] }
  | ImageEntry
  | { kind: 'error'; id: string; call: ToolCallBlock }
  | { kind: 'retry'; id: string }

export type SystemEntry = { id: string; label: 'context' | 'thinking' | 'prompt'; name?: string; text: string }
export type Timeline = { entries: TimelineEntry[]; system: SystemEntry[] }
export type ActivityTitle = { text: string; icon: ActivitySymbol; groupId?: string }

export function keepInCollapsedTimeline(entry: TimelineEntry): boolean {
  return entry.kind === 'browser'
    || entry.kind === 'image' && 'kind' in entry.call && readImageAttachments(entry.call).length > 0
}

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

function activityFamily(name: string): ActivityFamily {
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
    default: return sessionActivity(name) ? 'session' : 'other'
  }
}

export function activityIcon(name: string): ActivitySymbol {
  return sessionActivity(name)?.icon ?? activityFamily(name)
}

const familyActions: Record<ActivityFamily, OutputKey> = {
  read: 'activityReadFile', find: 'activitySearchFiles', command: 'activityRunCommand',
  edit: 'activityEditFile', web: 'activitySearchWeb', browse: 'activityReadWeb', other: 'activityCallTool',
  session: 'activityCallTool',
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
  return sessionActivity(call.name)?.action ?? familyActions[activityFamily(call.name)]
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
    case 'session': return undefined
    case 'other': return call.name || undefined
  }
}

function toolCommand(call: ToolCallBlock): string | undefined {
  const value = call.args?.value?.('command')
  return typeof value === 'string' ? value : argument(call, 'command')
}

function singleLine(value: string | undefined): string | undefined {
  return value?.replace(/\s+/gu, ' ').trim() || undefined
}

function fileName(path: string): string {
  return path.split(/[\\/]/u).filter(Boolean).at(-1) ?? path
}

export function toolDetailLabel(call: ToolCallBlock, t: Translate): string {
  const phase = toolPhase(call)
  const action = t(toolAction(call))
  const session = sessionActivity(call.name)
  if (session) {
    if ('kind' in call) {
      const label = sessionResultLabel(session.op, call)
      return label ? t(label) : `${t('activityCallTool')} ${call.name}`
    }
    return t(phase === 'preparing' ? 'activityPreparing' : 'activityRunning').replace('{action}', action)
  }
  const family = activityFamily(call.name)
  const detail = singleLine(toolDetail(call))
  if (family === 'command') return singleLine(toolCommand(call)) ?? detail ?? action
  if (family === 'web' || family === 'find') {
    const query = detail ?? (family === 'web' ? singleLine(readWebSearch(phase, call).query) : undefined)
    return query ? t('activityDetailSearch').replace('{target}', () => query) : action
  }
  if (detail && (family === 'read' || family === 'edit')) {
    const target = fileName(detail)
    if (phase === 'result') {
      const key = family === 'read' ? 'activityDetailRead' : call.name === 'write' ? 'activityDetailWrite' : 'activityDetailEdit'
      return t(key).replace('{target}', () => target)
    }
    return `${t('activityRunning').replace('{action}', action)} ${target}`
  }
  return detail ? `${action} ${detail}` : action
}

const groupLabels: Record<ActivityFamily, readonly [OutputKey, OutputKey]> = {
  read: ['groupReadOne', 'groupRead'], find: ['groupFindOne', 'groupFind'], command: ['groupCommandOne', 'groupCommand'],
  edit: ['groupEditOne', 'groupEdit'], web: ['webSearchDone', 'groupWeb'], browse: ['groupBrowseOne', 'groupBrowse'],
  other: ['groupOtherOne', 'groupOther'], session: ['groupSession', 'groupSession'],
}

export function activityGroupLabel(calls: readonly ToolCallBlock[], t: Translate): string {
  const counts = new Map<ActivityFamily, number>()
  let firstSessionLabel: OutputKey | undefined
  for (const call of calls) {
    if (!('kind' in call)) continue
    const family = activityFamily(call.name)
    const session = sessionActivity(call.name)
    if (session && !counts.has(family)) firstSessionLabel = sessionResultLabel(session.op, call)
    counts.set(family, (counts.get(family) ?? 0) + 1)
  }
  if (!counts.size) return t('activityRunning').replace('{action}', t(toolAction(calls[0]!)))
  return [...counts].map(([family, count]) => {
    const label = family === 'session' && count === 1 ? firstSessionLabel : undefined
    return t(label ?? groupLabels[family][count === 1 ? 0 : 1]).replace('{count}', String(count))
  }).join(t('summaryActionSeparator'))
}

function textParts(content: readonly unknown[] | undefined): string {
  return (content ?? []).flatMap(part => typeof part === 'object' && part !== null && 'type' in part
    && part.type === 'text' && 'text' in part && typeof part.text === 'string' ? [part.text] : []).join('\n\n')
}

export function toolResultText(call: ToolCallBlock): string {
  return 'kind' in call ? call.error?.reason || textParts(call.content) : ''
}

function containsQuestion(call: ToolCallBlock): boolean {
  return call.name === 'ask_user_question' || (call.subCalls?.some(containsQuestion) ?? false)
}

// This wire shape also covers kinds registered by newer hosts, such as question-reply.
type OrderedChatNode = NonNullable<ReturnType<ChatNodeStore['get']>> & { kind: string; data: unknown }

const projectableKinds = new Set(['assistant-step', 'tool-call', 'context', 'model-retry'])

export interface TimelineSlice {
  keys: string[]
  data: Set<unknown>
  boundaryKey: string
}

function isNativeInteraction(node: OrderedChatNode | undefined): boolean {
  if (node?.visibility !== 'visible') return false
  return node.kind === 'steering' || node.kind === 'question-reply'
    || node.kind === 'tool-call' && containsQuestion((node.data as ToolChatData).root)
}

function hasPendingQuestion(call: ToolCallBlock): boolean {
  return call.name === 'ask_user_question' && toolPhase(call) !== 'result'
    || (call.subCalls?.some(hasPendingQuestion) ?? false)
}

/** Preserve each native interaction and give the work on either side its own chronological seat. */
export function splitTurnTimeline(nodes: ChatNodeStore, keys: readonly string[], updates?: ReadonlyMap<string, unknown>) {
  const ordered = keys.map(key => nodes.get(key) as OrderedChatNode | undefined)
  const firstOutput = ordered.findIndex(node => node?.kind === 'turn-process') + 1
  const boundary = ordered.findIndex((node, index) => index >= firstOutput && isNativeInteraction(node))
  if (boundary === -1) return

  const prefix: TimelineSlice = { keys: [], data: new Set(), boundaryKey: keys[boundary]! }
  const continuations = new Map<string, TimelineSlice>()
  let current: TimelineSlice | undefined = prefix
  let followingBoundary = prefix.boundaryKey
  let activeAnchor: string | undefined
  let waitingForQuestion = false
  for (const [index, node] of ordered.entries()) {
    if (node === undefined) continue
    const key = keys[index]!
    if (index >= boundary && isNativeInteraction(node)) {
      current = undefined
      followingBoundary = key
      activeAnchor = undefined
      waitingForQuestion = node.kind === 'tool-call' && hasPendingQuestion((node.data as ToolChatData).root)
      continue
    }
    if (index > boundary && node.kind === CONTINUATION_NODE && current === undefined && node.visibility === 'visible') {
      current = { keys: [], data: new Set(), boundaryKey: followingBoundary }
      const { continuationId } = node.data as ContinuationChatData
      continuations.set(continuationId, current)
      activeAnchor = continuationId
      continue
    }
    if (updates?.has(key)) {
      // Updates between an input and the next continuation have no public row.
      (current ?? prefix).keys.push(key)
    } else if (current && projectableKinds.has(node.kind)) {
      current.keys.push(key)
      current.data.add(node.data)
    }
  }
  return { ...prefix, continuations, activeAnchor: waitingForQuestion ? undefined : activeAnchor }
}

type TimelineEvent = { time: number; seq: number; entry: Exclude<TimelineEntry, { kind: 'group' }> | ToolCallBlock }

type AssistantEntry = Extract<TimelineEntry, { kind: 'note' | 'response' }>

function assistantEntry(assistant: AssistantChatData, closingStep: number | null, liveTail: boolean): AssistantEntry | undefined {
  if (assistant.step === closingStep) return
  const id = `step:${assistant.step}`
  const text = publicProgress(assistant)
  const rich = assistant.blocks.some(block => block.kind !== 'text' && block.kind !== 'reasoning' && block.kind !== 'tool-call')
  if (rich || liveTail && text && !assistant.blocks.some(block => block.kind === 'tool-call')) {
    return { kind: 'response', id, assistant }
  }
  if (text) return { kind: 'note', id, text, running: assistant.status === 'running' }
}

function thinkingEntry(assistant: AssistantChatData): SystemEntry | undefined {
  const reasoning = assistant.blocks.flatMap(block => block.kind === 'reasoning' && block.text.trim() ? [block.text] : [])
  if (reasoning.length) return { id: `step:${assistant.step}`, label: 'thinking', text: reasoning.join('\n\n') }
}

function addTool(events: TimelineEvent[], call: ToolCallBlock) {
  if (containsQuestion(call)) return
  const result = 'kind' in call
  const position = { time: result ? call.callTime ?? call.time : call.time, seq: result ? call.seq : 0 }
  const id = `tool:${call.callId}`
  if (call.name === PROGRESS_TOOL) {
    const text = result ? reportedProgress(call) : undefined
    if (text) events.push({ ...position, entry: { kind: 'note', id, text } })
  } else if (call.name === 'read_image') {
    events.push({ ...position, entry: { kind: 'image', id, call } })
  } else if (toolFailed(call)) {
    events.push({ ...position, entry: { kind: 'error', id, call } })
  } else {
    events.push({ ...position, entry: call })
  }
  for (const child of call.subCalls ?? []) addTool(events, child)
}

/** Activity runs span hidden context and reasoning. Public prose and dedicated rows end the run. */
export function projectTimeline(tools: readonly ToolChatData[], assistants: readonly AssistantChatData[],
  contexts: readonly ContextData[], retries: readonly RetryData[], closingStep: number | null, live: boolean,
  browserEnd?: BrowserEndState): Timeline {
  const events: TimelineEvent[] = []
  const system: { time: number; entry: SystemEntry }[] = []
  for (const context of contexts) {
    const producer = context.producer as { name?: string } | undefined
    system.push({ time: context.time, entry: {
      id: `context:${context.seq}`, label: 'context', name: producer?.name, text: textParts(context.content),
    } })
  }
  for (const assistant of assistants) {
    const reasoning = thinkingEntry(assistant)
    if (reasoning) system.push({ time: assistant.time, entry: reasoning })
    const entry = assistantEntry(assistant, closingStep, live && assistant === assistants.at(-1))
    if (entry) events.push({ time: assistant.time, seq: assistant.finalNode?.seq ?? -1, entry })
  }
  for (const { root } of tools) addTool(events, root)
  for (const { current } of retries) {
    const { time, seq } = current
    events.push({ time, seq, entry: { kind: 'retry', id: `retry:${seq}` } })
  }
  events.sort((a, b) => a.time - b.time || a.seq - b.seq)
  const entries: TimelineEntry[] = []
  let browser: BrowserEntry | undefined
  let captureOrder = 0
  const captures = new Map<string, BrowserCapture>()
  const shown = new Map<BrowserEntry, number>()
  let printedCapture: (BrowserCapture & { output: string }) | undefined
  // Group before the elapsed-time filter can hide the notes and tools separating two runs.
  const pendingImages: ImageEntry[] = []
  let previews: Attachment[] = []
  function finishImages() {
    if (!pendingImages.length) return
    if (previews.length >= IMAGE_STRIP_MIN) entries.push({ ...pendingImages[0], strip: previews })
    else entries.push(...pendingImages)
    pendingImages.length = 0
    previews = []
  }
  for (const { entry } of events) {
    if (!('id' in entry && entry.kind === 'image')) finishImages()
    const call = 'id' in entry ? entry.kind === 'error' ? entry.call : undefined : entry
    const command = call && (call.name === 'bash' || call.name === 'pwsh') ? toolCommand(call) : undefined
    if (call && command && isBrowserCommand(call.name, command)) {
      const action = singleLine(argument(call, 'description'))
      if (!browser || browser.state === 'finished' || browser.state === 'stopped') {
        browser = { kind: 'browser', id: 'browser:' + call.callId, callId: call.callId, state: 'running' }
        entries.push(browser)
      }
      const previousAction = browser.action
      browser.state = 'running'
      browser.callId = call.callId
      if (action) browser.action = action
      if ('kind' in call) {
        const output = textParts(call.content).trimEnd()
        if (call.error?.code === 'interrupted' || /\n?\[stopped: [^\n]+\]$/u.test(output)
          || (call.meta as { stopped?: unknown } | undefined)?.stopped === true) {
          browser.state = 'stopped'
        } else if (toolFailed(call) || /^\[(?:exit code: (?!0\])[^\n]+|timed out after [^\n]+|killed by signal: [^\n]+)\]$/mu.test(output)) {
          browser.state = 'failed'
        } else {
          const script = call.args?.text?.('command') ?? command
          const receipt = readBrowserReceipt(output, script)
          const paths = declaredScreenshotPaths(script)
          if (receipt.preview) paths.push(receipt.preview)
          for (const path of paths) captures.set(path, { owner: browser, order: ++captureOrder })
          const screenshotOutput = browserScreenshotOutput(script, output)
          if (screenshotOutput) {
            printedCapture = { output: screenshotOutput, owner: browser, order: ++captureOrder }
          }
          if (receipt.finished) {
            browser.state = 'finished'
            browser.action = receipt.summary ?? previousAction ?? action
          }
        }
      }
      continue
    }
    if ('id' in entry && entry.kind === 'image' && (captures.size || printedCapture)) {
      const requested = argument(entry.call, 'file_path', 'path')
      const canonical = 'kind' in entry.call ? (entry.call.meta as { path?: unknown } | undefined)?.path : undefined
      const paths = [typeof canonical === 'string' ? canonical : undefined, requested]
      const declared = paths.find(path => path !== undefined && captures.has(path))
      const printed = printedCapture && paths.some(path => hasBrowserScreenshotPath(printedCapture?.output, path))
        ? printedCapture : undefined
      const capture = declared === undefined ? printed : captures.get(declared)
      if (capture) {
        finishImages()
        if (!('kind' in entry.call)) continue
        const preview = readImageAttachments(entry.call).at(-1)
        if (preview) {
          if (capture.order >= (shown.get(capture.owner) ?? 0)) {
            capture.owner.preview = preview
            shown.set(capture.owner, capture.order)
          }
          if (declared !== undefined) captures.delete(declared)
          if (printed?.owner === capture.owner) printedCapture = undefined
          continue
        }
      }
    }
    if ('id' in entry && entry.kind === 'image') {
      const { call } = entry
      if ('kind' in call && !call.error?.reason) {
        const images = readImageAttachments(call)
        if (images.length && !imageResultText(call.content, true)) {
          pendingImages.push(entry)
          previews.push(...images)
          continue
        }
      }
      finishImages()
    }
    if ('id' in entry) {
      entries.push(entry)
    } else {
      const previous = entries.at(-1)
      if (previous?.kind === 'group') previous.calls.push(entry)
      // Keep the disclosure when the host replaces a preparing call and reorders parallel calls.
      else entries.push({ kind: 'group', id: `group:${previous?.id ?? 'start'}`, calls: [entry] })
    }
  }
  finishImages()
  if (browser?.state === 'running' && (!live || browserEnd)) browser.state = browserEnd ?? 'finished'
  return { entries, system: system.sort((a, b) => a.time - b.time).map(({ entry }) => entry) }
}

function settledToolTree(call: ToolCallBlock): boolean {
  return 'kind' in call && (call.subCalls?.every(settledToolTree) ?? true)
}

function replaceRow<Row>(rows: Row[], index: number, row: Row | undefined): Row[] {
  if (row === undefined || rows[index] === row) return rows
  const next = rows.slice()
  next[index] = row
  return next
}

/**
 * Host snapshots replace changed data objects. When only the last step's content changes, a row
 * at the same sort position can be replaced without regrouping tools or re-reading their results.
 * Preparing/started tools may carry mutable arguments, so their turns always use the full pass.
 */
export function createTimelineProjector(): typeof projectTimeline {
  type Inputs = Parameters<typeof projectTimeline>
  let cache: { input: Inputs; timeline: Timeline; outputIndex: number; thinkingIndex: number } | undefined
  return (...input) => {
    const [tools, assistants, contexts, retries, closingStep, live, browserEnd] = input
    const tail = assistants.at(-1)
    if (live && tail && cache) {
      const [oldTools, oldSteps, oldContexts, oldRetries, oldClosingStep, , oldBrowserEnd] = cache.input
      const oldTail = oldSteps.at(-1)
      if (tools === oldTools && contexts === oldContexts && retries === oldRetries
        && closingStep === oldClosingStep && browserEnd === oldBrowserEnd
        && tail.step === oldTail?.step && tail.time === oldTail.time && tail.finalNode?.seq === oldTail.finalNode?.seq
        && assistants.length === oldSteps.length
        && assistants.every((step, index) => index === assistants.length - 1 || step === oldSteps[index])) {
        const { outputIndex, thinkingIndex, timeline } = cache
        let output = assistantEntry(tail, closingStep, true)
        let thinking = thinkingEntry(tail)
        if (Boolean(output) === (outputIndex >= 0) && Boolean(thinking) === (thinkingIndex >= 0)) {
          const oldOutput = timeline.entries[outputIndex]
          const oldThinking = timeline.system[thinkingIndex]
          if (output?.kind === 'note' && oldOutput?.kind === 'note'
            && output.text === oldOutput.text && output.running === oldOutput.running) output = oldOutput
          if (thinking?.text === oldThinking?.text) thinking = oldThinking
          cache.input = input
          return cache.timeline = {
            entries: replaceRow(timeline.entries, outputIndex, output),
            system: replaceRow(timeline.system, thinkingIndex, thinking),
          }
        }
      }
    }
    const timeline = projectTimeline(...input)
    cache = undefined
    if (live && tail && tools.every(({ root }) => settledToolTree(root))
      && assistants.every((step, index) => index === assistants.length - 1 || step.step !== tail.step)) {
      const id = `step:${tail.step}`
      cache = { input, timeline, outputIndex: timeline.entries.findIndex(entry => entry.id === id),
        thinkingIndex: timeline.system.findIndex(entry => entry.id === id) }
    }
    return timeline
  }
}

function reasoningTitle(assistant: AssistantChatData | undefined): string | undefined {
  if (assistant?.status !== 'running') return
  const reasoning: unknown = assistant.blocks.findLast(block => block.kind === 'reasoning')?.text
  if (typeof reasoning !== 'string') return
  return reasoning.slice(-4096).split(/\r?\n/u).map(line =>
    /^[\t ]*\*\*([^*]{1,80})\*\*[：:]?[\t ]*$/u.exec(line)?.[1]?.trim(),
  ).findLast(title => !!title)
}

export function activeTimelineTitle(timeline: Timeline, assistant: AssistantChatData | undefined, t: Translate): ActivityTitle | undefined {
  const last = timeline.entries.at(-1)
  if (last?.kind === 'group') {
    const current = last.calls.findLast(call => toolPhase(call) !== 'result') ?? last.calls.at(-1)!
    const session = sessionActivity(current.name)
    if (session && 'kind' in current) return
    const icon = activityIcon(current.name)
    const action = t(toolPhase(current) === 'preparing' ? 'activityPreparing' : 'activityRunning')
      .replace('{action}', t(toolAction(current)))
    const detail = toolDetail(current)?.split(/\r?\n/u, 1)[0]?.trim()
    const label = detail && (icon === 'read' || icon === 'edit') ? fileName(detail) : detail
    return { icon, groupId: last.id, text: label ? `${action} · ${label}` : session ? action : reasoningTitle(assistant) ?? action }
  }
  // Images already show their own running state. Let the visible reply stream speak for itself.
  if (last?.kind === 'image' && toolPhase(last.call) !== 'result') return
  if (last?.kind === 'response' && assistant?.blocks.at(-1)?.kind === 'text') return
  if (timeline.entries.some(entry => entry.kind === 'browser' && entry.state === 'running')) return
  return { icon: 'other', text: reasoningTitle(assistant) ?? t('thinkingRunning') }
}

export function turnAnswerStep(answerStep: number | null | undefined, last: AssistantChatData | undefined): number | null {
  if (answerStep != null) return answerStep
  return last?.blocks.some(block => block.kind === 'text' ? block.text.trim()
    : block.kind !== 'tool-call' && block.kind !== 'reasoning') ? last.step : null
}
