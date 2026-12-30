// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import type { ComponentProps, ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import type { AssistantChatData, ChatNode, ChatSnapshot, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Assistant } from '../src/client/Assistant.tsx'
import { TurnProcess } from '../src/client/TurnProcess.tsx'
import { TurnStageSummaries } from '../src/client/TurnStageSummaries.tsx'
import { activeTimelineTitle, projectTimeline } from '../src/client/stage-summary.ts'
import { DEFAULTS, type Layout } from '../src/preferences.ts'
import { zh } from '../src/client/locales.ts'

const styles = readFileSync(resolve('src/client/styles.css'), 'utf8')

vi.mock('../src/client/stream.tsx', () => ({ StreamMarkdown: ({ text }: { text: string }) => <p>{text}</p> }))
vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({ JsonBlock: ({ label }: { label: string }) => <pre>{label}</pre>, MarkdownText: ({ text }: { text: string }) => <p>{text}</p> }))

type Props = ComponentProps<typeof Assistant>
type Data = Props['node']['data']
type Blocks = Data['blocks']

function unused(): never { throw new Error('Assistant requested an unrelated host capability') }

function props(options: {
  blocks: Blocks
  layout?: Layout
  status?: Data['status']
  step?: number
  sessionId?: string
  renderMessageImages?: Props['renderMessageImages']
  /** Optional Turn-process projection; without it the old concise behavior stays. */
  turnProcess?: unknown
  /** Simulate a closed Turn whose last Assistant step is this one. */
  closedFinalStep?: boolean
}): Props {
  const { blocks, layout = 'cards', status = 'settled', step = 2, sessionId = 'synthetic-concise',
    renderMessageImages, turnProcess, closedFinalStep = false } = options
  const finalNode = { kind: 'assistant' as const, seq: 10, time: 100, turn: 1, step, blocks,
    ...(status === 'interrupted' ? { interrupted: true as const } : {}) }
  const data = { status, turn: 1, step, blocks, time: 100, ...(status === 'running' ? {} : { finalNode }) }
  // This fixture publishes only the keys a test opts into; other merged keys have no value.
  const useTurnData = ((key: string) => key === 'turn-process' ? turnProcess : undefined) as Props['useTurnData']
  const finalStep = { data: { get: (key: string) => key === 'assistant-step' ? data : undefined } }
  const steps = closedFinalStep ? [finalStep] as unknown as Props['node']['location']['turn']['steps'] : []
  return {
    node: {
      key: 'assistant-step:1:2', id: '1:2', kind: 'assistant-step', target: 'chat', anchorSeq: 2,
      visibility: 'visible', data,
      location: { kind: 'turn', turn: {
        turn: 1, start: undefined, end: undefined, status: closedFinalStep ? 'closed' : 'open', steps,
        data: { get: useTurnData, source: unused },
      } },
    },
    useTurnData,
    useOutputPreferences: selector => selector({ value: { ...DEFAULTS, layout }, status: 'ready', ready: true, writable: true, saving: false, error: false }),
    outputText: key => zh[key], t: key => key,
    openFile: vi.fn(), openSkill: unused, inspectCall: undefined, forkAt: unused,
    fileMentions: vi.fn(() => undefined),
    renderMessageImages: renderMessageImages ?? vi.fn(() => null), loadImage: unused,
    useDisclosure: unused, useChat: unused, useConversation: unused, useInput: unused,
    useWorkspaces: unused, useSessions: unused, useSessionStatus: unused, useSessionRetainInfo: unused,
    useSession: unused, useProjection: unused, sessionId: sessionId as Props['sessionId'],
    inputActions: { captureInsertion: unused, insertText: unused, setDraft: unused, addAttachments: unused,
      removeAttachment: unused, pruneAttachments: unused, submit: unused },
  } as Props
}

let root: Root | undefined
let mount: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  mount = document.createElement('div')
  document.body.append(mount)
  root = createRoot(mount)
})

afterEach(async () => {
  if (root) await act(async () => { root?.unmount() })
  root = undefined
  mount.remove()
  document.querySelector('style[data-timeline-test]')?.remove()
  document.documentElement.removeAttribute('data-dsh-output-renderer')
  vi.unstubAllGlobals()
})

async function render(element: ReactElement) {
  await act(async () => { root?.render(element) })
}

const control = () => mount.querySelector<HTMLButtonElement>('.dsh-output-thinking-toggle')
const fold = () => mount.querySelector<HTMLElement>('.dsh-output-thinking-body')

test('concise chat folds the reasoning by default and exposes a real disclosure control', async () => {
  await render(<Assistant {...props({ blocks: [{ kind: 'reasoning', text: '折叠的思考。' }, { kind: 'text', text: '可见的答复。' }] })} />)
  const toggle = control()!
  expect(toggle.tagName).toBe('BUTTON')
  expect(toggle.getAttribute('type')).toBe('button')
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(toggle.getAttribute('aria-controls')).toBe(fold()!.id)
  expect(fold()!.hasAttribute('hidden')).toBe(true)
  expect(fold()!.textContent).toContain('折叠的思考。')
  // Collapsed means hidden, not absent: the client never re-decides visibility from HTML text.
  expect(fold()!.getAttribute('hidden')).not.toBeNull()
})

test('the same control expands and collapses the body', async () => {
  await render(<Assistant {...props({ blocks: [{ kind: 'reasoning', text: '可展开的思考。' }, { kind: 'text', text: '答复。' }] })} />)
  await act(async () => { control()!.click() })
  expect(control()!.getAttribute('aria-expanded')).toBe('true')
  expect(fold()!.hasAttribute('hidden')).toBe(false)
  await act(async () => { control()!.click() })
  expect(control()!.getAttribute('aria-expanded')).toBe('false')
  expect(fold()!.hasAttribute('hidden')).toBe(true)
})

test('streaming, new blocks and settling keep the open choice, another step starts collapsed', async () => {
  await render(<Assistant {...props({ status: 'running', blocks: [{ kind: 'reasoning', text: '思考一。' }] })} />)
  await act(async () => { control()!.click() })
  expect(control()!.getAttribute('aria-expanded')).toBe('true')

  // Appended reasoning plus a first answer: same seat, so the choice must survive.
  await render(<Assistant {...props({ status: 'settled', blocks: [
    { kind: 'reasoning', text: '思考一。思考二。' }, { kind: 'text', text: '答复。' }] })} />)
  expect(control()!.getAttribute('aria-expanded')).toBe('true')

  // An interrupted settle is still the same seat.
  await render(<Assistant {...props({ status: 'interrupted', blocks: [
    { kind: 'reasoning', text: '思考一。思考二。' }, { kind: 'text', text: '部分答复。' }] })} />)
  expect(control()!.getAttribute('aria-expanded')).toBe('true')

  // Another recorded step starts collapsed.
  await render(<Assistant {...props({ step: 3, blocks: [{ kind: 'reasoning', text: '下一步思考。' }] })} />)
  expect(control()!.getAttribute('aria-expanded')).toBe('false')

  // Another session starts collapsed as well.
  await render(<Assistant {...props({ sessionId: 'another-session', blocks: [{ kind: 'reasoning', text: '别的会话。' }] })} />)
  expect(control()!.getAttribute('aria-expanded')).toBe('false')
})

test('the fold wraps only the reasoning, so answers and images stay outside it', async () => {
  const renderMessageImages = vi.fn(() => <span data-gallery="1" />)
  await render(<Assistant {...props({ renderMessageImages, blocks: [
    { kind: 'reasoning', text: '折叠的思考。' },
    { kind: 'text', text: '可见的答复。' },
    { kind: 'image', attachment: { id: 'img-1' } },
  ] })} />)
  expect(fold()!.textContent).toContain('折叠的思考。')
  expect(fold()!.textContent).not.toContain('可见的答复。')
  expect(fold()!.querySelector('[data-gallery]')).toBeNull()
  expect(mount.querySelector('.dsh-output-answer')?.textContent).toContain('可见的答复。')
  expect(mount.querySelector('[data-gallery]')).not.toBeNull()
})

test('a reply without reasoning offers no fold control at all', async () => {
  await render(<Assistant {...props({ blocks: [{ kind: 'text', text: '只有正文。' }] })} />)
  expect(control()).toBeNull()
  expect(mount.querySelector('.dsh-output-answer')?.textContent).toContain('只有正文。')
})

test.each(['reader', 'process', 'checklist'] as const)('%s keeps the reasoning fully expanded and offers no fold', layout => {
  const html = renderToStaticMarkup(<Assistant
    {...props({ layout, blocks: [{ kind: 'reasoning', text: '完整思考。' }] })} groupPart="reasoning" />)
  expect(html).toContain('完整思考。')
  expect(html).not.toContain('dsh-output-thinking-toggle')
  expect(html).not.toContain('hidden=""')
})

test('a running step that already appended text never claims the thinking is still running', async () => {
  await render(<Assistant {...props({ status: 'running', blocks: [
    { kind: 'reasoning', text: '已完成的思考。' }, { kind: 'text', text: '正在生成的答复。' }] })} />)
  expect(control()!.textContent).toBe(zh.thinkingSettled)
  expect(control()!.textContent).not.toBe(zh.thinkingRunning)
})

test('a running step whose reasoning is still the growing block reports it as running', async () => {
  await render(<Assistant {...props({ status: 'running', blocks: [{ kind: 'reasoning', text: '还在思考。' }] })} />)
  expect(control()!.textContent).toBe(zh.thinkingRunning)
})

test('the settled row describes the reasoning, never step or task success', async () => {
  await render(<Assistant {...props({ status: 'settled', blocks: [
    { kind: 'reasoning', text: '完整思考。' }, { kind: 'text', text: '答复。' }] })} />)
  expect(control()!.textContent).toBe(zh.thinkingSettled)
  expect(control()!.textContent).not.toContain(zh.stepSettled)
})

test('reasoning interrupted at its own block: the row owns the only interruption notice', () => {
  const shared = props({ status: 'interrupted', blocks: [{ kind: 'reasoning', text: '被中断的思考。' }] })
  const html = renderToStaticMarkup(<><Assistant {...shared} groupPart="reasoning" /><Assistant {...shared} groupPart="response" /></>)
  expect(html.match(/已停止/gu) ?? []).toHaveLength(0)
  expect(html.match(/思考中断/gu) ?? []).toHaveLength(1)
})

test('an answer interrupted after the thinking closed keeps one stopped label on the answer seat', () => {
  const shared = props({ status: 'interrupted', blocks: [
    { kind: 'reasoning', text: '完整思考。' }, { kind: 'text', text: '部分答复。' }] })
  const html = renderToStaticMarkup(<><Assistant {...shared} groupPart="reasoning" /><Assistant {...shared} groupPart="response" /></>)
  expect(html.match(/已停止/gu) ?? []).toHaveLength(1)
  expect(html.match(/思考中断/gu) ?? []).toHaveLength(0)
  // The fold row still names the finished process; the answer seat owns the interruption.
  expect(html).toContain(zh.thinkingSettled)
})

test('a reply with no reasoning still reports the interruption exactly once', () => {
  const shared = props({ status: 'interrupted', blocks: [{ kind: 'text', text: '只有部分正文。' }] })
  const html = renderToStaticMarkup(<><Assistant {...shared} groupPart="reasoning" /><Assistant {...shared} groupPart="response" /></>)
  expect(html.match(/已停止/gu) ?? []).toHaveLength(1)
  expect(html.match(/思考中断/gu) ?? []).toHaveLength(0)
  expect(html).not.toContain('dsh-output-thinking-toggle')
})

test('a step stopped after a tool call has closed its reasoning, so the row stays settled', () => {
  const shared = props({ status: 'interrupted', blocks: [
    { kind: 'reasoning', text: '完整思考。' }, { kind: 'tool-call' }] })
  const html = renderToStaticMarkup(<><Assistant {...shared} groupPart="reasoning" /><Assistant {...shared} groupPart="response" /></>)
  expect(html).toContain(zh.thinkingSettled)
  expect(html.match(/思考中断/gu) ?? []).toHaveLength(0)
  expect(html.match(/已停止/gu) ?? []).toHaveLength(1)
})

test('a step stopped on an empty text block has closed its reasoning too', () => {
  const shared = props({ status: 'interrupted', blocks: [
    { kind: 'reasoning', text: '完整思考。' }, { kind: 'text', text: '' }] })
  const html = renderToStaticMarkup(<><Assistant {...shared} groupPart="reasoning" /><Assistant {...shared} groupPart="response" /></>)
  expect(html).toContain(zh.thinkingSettled)
  expect(html.match(/思考中断/gu) ?? []).toHaveLength(0)
  expect(html.match(/已停止/gu) ?? []).toHaveLength(1)
})

test('a trailing interrupted reasoning block owns the notice even when text came first', () => {
  const shared = props({ status: 'interrupted', blocks: [
    { kind: 'text', text: '先输出的正文。' }, { kind: 'reasoning', text: '随后被中断的思考。' }] })
  const html = renderToStaticMarkup(<><Assistant {...shared} groupPart="reasoning" /><Assistant {...shared} groupPart="response" /></>)
  expect(html.match(/思考中断/gu) ?? []).toHaveLength(1)
  expect(html.match(/已停止/gu) ?? []).toHaveLength(0)
})


/** Minimal Turn-process projection: the current step owns the final answer. */
function process(step: number, overrides: Record<string, unknown> = {}) {
  return {
    turn: 1, controlAnchorSeq: 1, processStartSeq: 1, answerAnchorSeq: 10, answerStep: step,
    inlineReasoning: true, messageCount: 1, toolCallCount: 1, subagentCount: 0, ...overrides,
  }
}

test('a settled final answer keeps its reasoning available to the Turn disclosure', async () => {
  await render(<Assistant {...props({ closedFinalStep: true, turnProcess: process(2), blocks: [
    { kind: 'reasoning', text: '折叠的完整思考。' }, { kind: 'tool-call' }, { kind: 'text', text: '最终结论。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.getAttribute('data-output-conclusion')).toBe('true')
  expect(root.hasAttribute('data-output-process-open')).toBe(false)
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(root.querySelector('.dsh-output-thinking-body[hidden]')?.textContent).toContain('折叠的完整思考。')
  expect(root.querySelector('.dsh-output-answer')?.textContent).toContain('最终结论。')
})

test('a running final step keeps its live thinking row and no conclusion marker', async () => {
  await render(<Assistant {...props({ status: 'running', turnProcess: process(2), blocks: [
    { kind: 'reasoning', text: '仍在思考。' }, { kind: 'text', text: '正在生成。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.hasAttribute('data-output-conclusion')).toBe(false)
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(control()).not.toBeNull()
  expect(control()?.textContent).toBe(zh.thinkingSettled)
})

test('an interrupted final step keeps its thinking row and does not claim a conclusion', async () => {
  await render(<Assistant {...props({ status: 'interrupted', turnProcess: process(2), blocks: [
    { kind: 'reasoning', text: '被中断的思考。' }, { kind: 'text', text: '部分答复。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.hasAttribute('data-output-conclusion')).toBe(false)
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(control()).not.toBeNull()
})

test('only the Turn answer step enters conclusion mode', async () => {
  await render(<Assistant {...props({ step: 2, turnProcess: process(3), blocks: [
    { kind: 'reasoning', text: '中间步骤。' }, { kind: 'text', text: '中间答复。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.hasAttribute('data-output-conclusion')).toBe(false)
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(control()).not.toBeNull()
})

test('a closed final step with tool calls still enters conclusion when answerStep is null', async () => {
  await render(<Assistant {...props({ closedFinalStep: true,
    turnProcess: process(2, { answerStep: null, answerAnchorSeq: null }), blocks: [
      { kind: 'reasoning', text: '折叠的完整思考。' }, { kind: 'tool-call' }, { kind: 'text', text: '最终结论。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.getAttribute('data-output-conclusion')).toBe('true')
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(root.querySelector('.dsh-output-thinking-body[hidden]')?.textContent).toContain('折叠的完整思考。')
  expect(root.querySelector('.dsh-output-answer')?.textContent).toContain('最终结论。')
})

test('a final answer with prior Turn tools but no local reasoning still keeps only the answer', async () => {
  await render(<Assistant {...props({ closedFinalStep: true, turnProcess: process(2), blocks: [{ kind: 'text', text: '只含结论。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.getAttribute('data-output-conclusion')).toBe('true')
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(root.querySelector('.dsh-output-thinking')).toBeNull()
  expect(root.querySelector('.dsh-output-answer')?.textContent).toContain('只含结论。')
})

test('a pure final answer also has no process control', async () => {
  await render(<Assistant {...props({ closedFinalStep: true, turnProcess: process(2, { toolCallCount: 0, messageCount: 0, inlineReasoning: false }),
    blocks: [{ kind: 'text', text: '纯结论。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.getAttribute('data-output-conclusion')).toBe('true')
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(root.textContent).toContain('纯结论。')
})

test('non-concise layouts never enter conclusion mode even with a final answer projection', () => {
  const html = renderToStaticMarkup(<Assistant {...props({ layout: 'process', turnProcess: process(2), blocks: [
    { kind: 'reasoning', text: '完整思考。' }, { kind: 'text', text: '完整答复。' }] })} groupPart="reasoning" />)
  expect(html).not.toContain('data-output-conclusion')
  expect(html).toContain('完整思考。')
})

test('viewed image cards stay in the same place after the elapsed-time timeline collapses', async () => {
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  stylesheet.dataset.timelineTest = ''
  document.head.append(stylesheet)
  const openPreview = vi.fn()
  const base = props({ blocks: [], renderMessageImages: () => <button data-variant="single" onClick={openPreview}>打开图片</button> })
  const photo = { kind: 'tool-result', name: 'read_image', callId: 'photo', callTime: 200, time: 210, seq: 2,
    content: [{ type: 'image', attachment: { attachmentId: 'preview', name: 'preview.png',
      mediaType: 'image/png', width: 640, height: 360, bytes: 1024 } }],
    isError: false, subCalls: [],
  } as unknown as ToolResultNode
  const failed = { ...photo, callId: 'failed', callTime: 230, time: 240, isError: true, content: [] }
  const tools = createSnapshotStore<ToolChatData[]>([{ root: photo }, { root: failed }])
  const empty = createSnapshotStore([])
  const chat = { nodes: { turnDataSource: (_turn: number, kind: string) => kind === 'tool-call' ? tools : empty } } as unknown as ChatSnapshot
  const show = (closed: boolean) => <TurnProcess {...({
    ...base, node: { ...base.node, kind: 'turn-process', data: process(2), location: { kind: 'turn', turn: {
      ...base.node.location.turn, status: closed ? 'closed' : 'open', start: { time: 100 },
      end: closed ? { time: 2500, data: { reason: { kind: 'completed' } } } : undefined,
    } } }, useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat), t: () => '秒',
  } as ComponentProps<typeof TurnProcess>)} />

  await render(show(false))
  const card = mount.querySelector<HTMLElement>('[data-output-entry="image"] [data-output-media-card]')!
  const thumbnail = card.querySelector<HTMLButtonElement>('.dsh-output-image-gallery button')!
  expect(card.hasAttribute('data-output-media-compact')).toBe(false)
  expect(getComputedStyle(thumbnail).maxInlineSize).toBe('100%')
  thumbnail.focus()

  await render(show(true))
  const elapsed = mount.querySelector<HTMLButtonElement>('[data-output-process-toggle]')!
  expect(elapsed.getAttribute('aria-expanded')).toBe('false')
  expect(mount.querySelectorAll('[data-output-entry="image"]')).toHaveLength(1)
  expect(card.hasAttribute('data-output-media-compact')).toBe(true)
  expect(card.closest('[inert]')).toBeNull()
  expect(document.activeElement).toBe(thumbnail)
  await act(async () => thumbnail.click())
  expect(openPreview).toHaveBeenCalledOnce()

  await act(async () => elapsed.click())
  expect(mount.querySelectorAll('[data-output-entry="image"]')).toHaveLength(2)
  expect(mount.querySelector('[data-output-entry="image"] [data-output-media-card]')).toBe(card)
})

test('one timeline follows the live indicator and reopens with the same entries and a separate system disclosure', async () => {
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  stylesheet.dataset.timelineTest = ''
  document.head.append(stylesheet)
  document.documentElement.dataset.dshOutputRenderer = 'cards'
  const inspectCall = vi.fn()
  const base = { ...props({ blocks: [] }), inspectCall }
  const read: ToolChatData = { root: { kind: 'tool-result', time: 300, seq: 3, callTime: 290,
    callId: 'read-1', name: 'read', call: null, isError: false, content: [], subCalls: [],
    args: { textPrefix: (key: string) => key === 'file_path' ? 'src/option.go' : undefined },
  } as ToolResultNode }
  const edit: ToolChatData = { root: { kind: 'tool-result', time: 321, seq: 4, callTime: 320,
    callId: 'edit-1', name: 'edit', call: null, isError: false, content: [], subCalls: [],
    args: { textPrefix: (key: string) => key === 'file_path' ? 'docs/README.md' : undefined },
  } as ToolResultNode }
  const search: ToolChatData = { root: { kind: 'tool-result', time: 340, seq: 4, callTime: 330, callId: 'search-1',
    name: 'web_search', call: { name: 'web_search', argsRaw: '{"query":"输出"}' }, isError: false, content: [], subCalls: [],
    meta: { sources: [{ url: 'https://example.com/report', title: '核对报告' }], truncated: false },
  } as ToolResultNode }
  const tools = createSnapshotStore([read, edit, search])
  const assistants = createSnapshotStore<AssistantChatData[]>([{ status: 'settled', turn: 1, step: 1, time: 100, blocks: [
    { kind: 'reasoning', text: '私有思考' }, { kind: 'text', text: '我先核对配置。' },
    { kind: 'tool-call', name: 'read', callId: 'read-1', argsRaw: '{}' },
  ] }])
  const contexts = createSnapshotStore<ChatNode<'context'>['data'][]>([{ kind: 'context', seq: 2, time: 120,
    producer: { name: 'runtime-context' }, content: [{ type: 'text', text: '运行上下文详情' }],
  } as ChatNode<'context'>['data']])
  const empty = createSnapshotStore([])
  const chat = { nodes: { turnDataSource: (_turn: number, kind: string) =>
    kind === 'tool-call' ? tools : kind === 'context' ? contexts : kind === 'assistant-step' ? assistants : empty,
  } } as unknown as ChatSnapshot
  const source = (closed: boolean) => ({
    ...base, node: { ...base.node, kind: 'turn-process', data: process(2), location: { kind: 'turn', turn: {
      ...base.node.location.turn, status: closed ? 'closed' : 'open', start: { time: Date.now() - 2300 },
      end: closed ? { time: Date.now(), data: { reason: { kind: 'completed' } } } : undefined,
    } } }, useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat), t: () => '秒',
  } as ComponentProps<typeof TurnProcess>)
  const view = (closed: boolean) => <>
    <div data-slot="conversation.chat.flow">
      <div data-chat-turn="1" data-chat-flow-kind="turn-process"><TurnProcess {...source(closed)} /></div>
      {closed ? <div data-chat-node-key="answer" data-chat-turn="1" data-chat-flow-kind="assistant-step">
        <Assistant {...props({ closedFinalStep: true, turnProcess: process(2), blocks: [{ kind: 'text', text: '最终答复。' }] })} />
      </div>
        : <div data-chat-running>宿主原生运行状态</div>}
    </div>
  </>
  await render(view(false))
  const timeline = mount.querySelector('[data-output-timeline]')!
  const answer = timeline.querySelector('[data-output-stage-note]')!
  const group = timeline.querySelector('.dsh-output-activity-group button')!
  const live = timeline.querySelector('[data-output-live]')!
  expect(answer.textContent).toBe('我先核对配置。')
  expect(getComputedStyle(answer).getPropertyValue('--output-leading').trim()).toBe('1.55')
  expect(group.textContent).toBe('正在搜索网页')
  expect(live.querySelector('time')).not.toBeNull()
  expect(live.textContent).toMatch(/^深度求索中 · 用时\d+秒$/u)
  expect(live.querySelector('[role="status"]')).toBeNull()
  expect(mount.querySelectorAll('[data-output-live-title]')).toHaveLength(1)
  const stream = timeline.querySelector('.dsh-output-timeline-entries')!
  expect(live.compareDocumentPosition(stream) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(getComputedStyle(timeline).getPropertyValue('--output-timeline-gap').trim()).toBe('10px')
  for (const value of [getComputedStyle(stream).rowGap, getComputedStyle(stream).marginBlockStart]) {
    expect(['var(--output-timeline-gap)', '10px']).toContain(value)
  }
  for (const row of [live, group]) {
    expect(getComputedStyle(row).display).toBe('flex')
    expect(getComputedStyle(row).alignItems).toBe('center')
    expect(getComputedStyle(row).minBlockSize).toBe('20px')
    expect(getComputedStyle(row).lineHeight).toBe('1.45')
  }
  for (const entry of stream.children) {
    expect(Number.parseFloat(getComputedStyle(entry).marginBlockStart) || 0).toBe(0)
    expect(Number.parseFloat(getComputedStyle(entry).marginBlockEnd) || 0).toBe(0)
  }
  expect(getComputedStyle(timeline.parentElement!).display).toBe('block')
  expect(getComputedStyle(mount.querySelector('[data-chat-running]')!).display).toBe('none')
  expect(timeline.textContent).not.toContain('运行上下文详情')
  expect(timeline.textContent).not.toContain('私有思考')
  const entries = [...timeline.querySelectorAll('[data-output-entry]')]
  await render(view(true))
  const elapsed = timeline.querySelector<HTMLButtonElement>('[data-output-process-toggle]')!
  expect(elapsed.textContent).toBe('用时 2秒')
  expect(elapsed.getAttribute('aria-expanded')).toBe('false')
  expect(timeline.querySelector('[data-output-live]')).toBeNull()
  expect(timeline.querySelector('[data-output-live-title]')).toBeNull()
  expect(group.textContent).toBe('已读取 1 个文件，修改了文件，已搜索网页')
  expect(getComputedStyle(elapsed).minBlockSize).toBe('20px')
  expect(getComputedStyle(mount.querySelector('[data-chat-node-key="answer"]')!).getPropertyValue('--dsh-chat-flow-gap').trim()).toBe('10px')
  const body = document.getElementById(elapsed.getAttribute('aria-controls')!)!
  expect(body.hasAttribute('inert')).toBe(true)
  expect(mount.querySelector('.dsh-output-assistant[data-output-conclusion]')?.textContent).toContain('最终答复。')
  await act(() => elapsed.click())
  expect(body.hasAttribute('inert')).toBe(false)
  expect([...timeline.querySelectorAll('[data-output-entry]')]).toEqual(entries)
  expect(timeline.querySelector('a[href="https://example.com/report"]')).toBeNull()
  await act(() => (group as HTMLButtonElement).click())
  const details = timeline.querySelector('.dsh-output-activity-details')!
  expect(Number.parseFloat(getComputedStyle(details).marginBottom)).toBe(0)
  expect(getComputedStyle(details).gap).toBe('8px')
  const rows = Array.from(details.querySelectorAll<HTMLButtonElement>('button.dsh-output-activity-detail'))
  expect(rows.map(row => row.textContent)).toEqual(['已读取 option.go', '已修改 README.md', '搜索 "输出"'])
  expect(rows.map(row => row.querySelector('svg')?.getAttribute('data-output-activity-icon'))).toEqual(['read', 'edit', 'find'])
  expect(rows.map(row => row.querySelector('svg')?.getAttribute('width'))).toEqual(['14', '14', '14'])
  for (const row of rows) {
    expect(getComputedStyle(row).display).toBe('flex')
    expect(getComputedStyle(row).gap).toBe('7px')
    const label = getComputedStyle(row.querySelector('span')!)
    expect(label.whiteSpace).toBe('nowrap')
    expect(label.textOverflow).toBe('ellipsis')
  }
  await act(() => rows[2]!.click())
  expect(inspectCall).toHaveBeenCalledExactlyOnceWith('search-1')
  const drawer = timeline.querySelector<HTMLButtonElement>('.dsh-output-system-drawer > button')!
  expect(drawer.textContent).toBe('查看已折叠的 2 条系统上下文与原始思考')
  expect(drawer.getAttribute('aria-expanded')).toBe('false')
  expect(Number.parseFloat(getComputedStyle(drawer.parentElement!).marginBlockStart) || 0).toBe(0)
  expect(body.textContent).not.toContain('运行上下文详情')
  await act(() => drawer.click())
  expect(timeline.textContent).toContain('runtime-context')
  expect(timeline.querySelectorAll('.dsh-output-system-drawer .dsh-output-activity-details button[aria-expanded="false"]')).toHaveLength(2)
  expect(styles).not.toMatch(/(?:reading-)?order:\s*[12];|padding-inline-start:\s*20px/u)
})

test('only a live cards timeline restores the DSH 0.4 empty controller height', async () => {
  const sheet = document.createElement('style')
  sheet.textContent = '[data-chat-empty] { height: 0; margin-top: 0; }' + styles
  sheet.dataset.timelineTest = ''
  document.head.append(sheet)
  document.documentElement.dataset.dshOutputRenderer = 'cards'
  await render(<>
    <div id="stream" data-chat-flow-kind="turn-process" data-chat-empty>
      <section data-output-timeline><div data-output-live /></section>
    </div>
    <div id="empty" data-chat-flow-kind="turn-process" data-chat-empty />
    <div id="other" data-chat-flow-kind="tool-call" data-chat-empty><div data-output-live /></div>
  </>)
  const height = (id: string) => getComputedStyle(mount.querySelector(id)!).height
  expect(height('#stream')).toBe('auto')
  expect(height('#empty')).toBe('0px')
  expect(height('#other')).toBe('0px')
  document.documentElement.removeAttribute('data-dsh-output-renderer')
  expect(height('#stream')).toBe('0px')
})

test('only visible section updates move inside elapsed time, including update-only and restored turns', async () => {
  document.documentElement.dataset.dshOutputRenderer = 'cards'
  const base = props({ blocks: [] })
  const message = { reset: false, notices: ['Section notice'], changes: [
    { name: 'tool:pwsh', change: 'updated', text: 'New section', notices: [] },
    { name: 'old', change: 'removed', text: '', notices: ['Removed notice'] },
  ] }
  const records = [
    { key: 'initial', data: { text: 'Full prompt' } },
    { key: 'legacy', data: { text: 'Opaque prompt', update: true } },
    { key: 'hidden', data: { text: 'Hidden prompt', update: true, message } },
    { key: 'change', data: { text: 'Raw prompt', update: true, message } },
  ].map(row => ({ ...row, kind: 'system-prompt', visibility: row.key === 'hidden' ? 'hidden' : 'visible' }))
  const keys = records.map(row => row.key)
  const sources = new Map(records.map(row => [row.key, createSnapshotStore(row, { flush: 'sync' })]))
  const empty = createSnapshotStore([])
  const chat = { nodes: { get: (key: string) => sources.get(key)?.getSnapshot(), source: (key: string) => sources.get(key),
    turnDataSource: () => empty }, locations: { getTurn: () => keys } } as unknown as ChatSnapshot
  const view = (closed: boolean) => {
    const source = { ...base, node: { ...base.node, kind: 'turn-process', data: process(null),
      location: { kind: 'turn', turn: { turn: 1, status: closed ? 'closed' : 'open', start: { time: Date.now() - 3500 },
        end: closed ? { time: Date.now(), data: { reason: { kind: 'completed' } } } : undefined } } },
      useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat),
      t: (key: string, args?: { name: string }) => args ? key + ' ' + args.name : '秒',
    } as unknown as ComponentProps<typeof TurnProcess>
    return <div data-slot="conversation.chat.flow">
      <div data-chat-turn="1" data-chat-flow-kind="turn-process"><TurnProcess {...source} /></div>
      {records.map(row => <div key={row.key} data-chat-node-key={row.key} data-chat-flow-kind="system-prompt" data-chat-turn="1" />)}
      <div id="unrelated" data-chat-turn="2" data-chat-flow-kind="system-prompt" data-chat-node-key="change" />
    </div>
  }
  const hidden = (key: string) => getComputedStyle(mount.querySelector('[data-chat-node-key="' + key + '"]')!).display === 'none'
  const click = async (selector: string) => act(() => mount.querySelector<HTMLButtonElement>(selector)!.click())
  await render(view(false))
  expect(keys.map(hidden)).toEqual([false, false, false, true])
  expect(getComputedStyle(mount.querySelector('#unrelated')!).display).not.toBe('none')
  expect(mount.querySelector('.dsh-output-system-drawer')).toBeNull()
  const source = sources.get('change')!
  await act(() => source.set({ ...records[3]!, visibility: 'hidden' }))
  expect(hidden('change')).toBe(false)
  await act(() => source.set(records[3]!))
  await render(view(true))
  expect(hidden('change')).toBe(true)
  expect(mount.textContent).not.toContain('tool:pwsh')
  await click('[data-output-process-toggle]')
  expect(mount.textContent).not.toContain('tool:pwsh')
  await click('.dsh-output-system-drawer > button')
  const drawer = mount.querySelector('.dsh-output-system-drawer')!
  expect(drawer.textContent).toContain('系统提示词更新 · tool:pwsh, old')
  expect(drawer.textContent).not.toContain('New section')
  await click('.dsh-output-system-drawer .dsh-output-activity-details button')
  expect(drawer.textContent).toContain('Section notice\nmessage.systemSection.updated tool:pwsh\nNew section\nmessage.systemSection.removed old\nRemoved notice')
  expect(drawer.textContent).not.toContain('prompt')
  expect(drawer.querySelectorAll('.dsh-output-system-text')).toHaveLength(1)
  const update = drawer.querySelector('button[aria-expanded="true"]')!
  await click('[data-output-process-toggle]')
  expect(update.closest('[inert]')).toBe(mount.querySelector('.dsh-output-timeline-body > div'))
  await click('[data-output-process-toggle]')
  expect(update.closest('[inert]')).toBeNull()
  await click('.dsh-output-system-drawer > button')
  expect(drawer.querySelector('.dsh-output-activity-details')!.closest('[inert]')).not.toBeNull()
})

test.each(['question', 'question-reply', 'steering'] as const)('%s stays in the native flow between earlier and later output', async boundary => {
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  stylesheet.dataset.timelineTest = ''
  document.head.append(stylesheet)
  document.documentElement.dataset.dshOutputRenderer = 'cards'
  const base = props({ blocks: [] })
  const makeRead = (id: string, time: number): ToolChatData => ({
    root: { kind: 'tool-result', time, seq: time, callTime: time - 1, name: 'read', callId: id,
      call: null, content: [], subCalls: [], isError: false } as ToolResultNode,
  })
  const read = makeRead('before', 10)
  const after = makeRead('after', 40)
  const question: ToolChatData = { root: {
    phase: 'start', turn: 1, step: 1, time: 20, callId: 'ask', name: 'ask_user_question', argsRaw: '{}', subCalls: [],
  } as ToolChatData['root'] }
  const later: AssistantChatData = { status: 'settled', time: 50, turn: 1, step: 2, blocks: [
    { kind: 'text', text: '交互之后的阶段旁白' }, { kind: 'tool-call', callId: 'after', name: 'read', argsRaw: '{}' },
  ] }
  const currentKind = boundary === 'question' ? 'tool-call' : boundary
  const records = [
    { key: 'control', kind: 'turn-process', data: process(null) },
    { key: 'before', kind: 'tool-call', data: read },
    { key: 'native-input', kind: currentKind, data: boundary === 'question' ? question : {} },
    { key: 'after', kind: 'tool-call', data: after },
    { key: 'assistant-after', kind: 'assistant-step', data: later },
  ].map(record => ({ ...record, visibility: 'visible' }))
  const scoped = records.map(row => row.key)
  const tools = createSnapshotStore(boundary === 'question' ? [read, question, after] : [read, after])
  const assistants = createSnapshotStore([later])
  const empty = createSnapshotStore([])
  const chat = { nodes: { get: (key: string) => records.find(row => row.key === key),
    turnDataSource: (_turn: number, kind: string) => kind === 'tool-call' ? tools : kind === 'assistant-step' ? assistants : empty,
  }, locations: { getTurn: () => scoped } } as unknown as ChatSnapshot
  const source = { ...base, node: { ...base.node, ...records[0], data: process(null) },
    useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat),
  } as unknown as ComponentProps<typeof TurnProcess>
  await render(<div data-slot="conversation.chat.flow">
    <div data-chat-turn="1" data-chat-flow-kind="turn-process"><TurnProcess {...source} /></div>
    <div id="native-mixed" data-chat-turn="1" data-chat-group-key="mixed">
      <div data-step-process-body>
        <div data-step-process-content>
          <div id="before-seat" data-chat-node-key="before" data-chat-turn="1" data-chat-flow-kind="tool-call">前面的原生工具</div>
          <div data-chat-node-key="empty" data-chat-turn="1"><div data-slot="conversation.chat.node" /></div>
          <div id="native-input" data-chat-node-key="native-input" data-chat-turn="1" data-chat-flow-kind={currentKind}>
            {boundary === 'question' ? <button type="button" data-tool="ask_user_question" data-state="running">等待回答</button> : '穿插的输入'}
          </div>
          <div id="after-seat" data-chat-node-key="after" data-chat-turn="1" data-chat-flow-kind="tool-call">后续原生工具</div>
        </div>
      </div>
    </div>
    <div id="assistant-after" data-chat-turn="1" data-chat-node-key="assistant-after" data-chat-flow-kind="assistant-step">交互之后的阶段旁白</div>
    <div id="other-turn" data-chat-turn="2" data-chat-node-key="other" data-chat-flow-kind="assistant-step">后续回合</div>
  </div>)
  const timeline = mount.querySelector('[data-output-timeline]')!
  const input = mount.querySelector('#native-input')!
  const afterSeat = mount.querySelector('#after-seat')!
  expect(timeline.querySelector('.dsh-output-activity-group > button')?.textContent).toBe('已读取 1 个文件')
  expect(timeline.textContent).not.toContain('交互之后的阶段旁白')
  expect(timeline.contains(input)).toBe(false)
  expect(getComputedStyle(input).display).not.toBe('none')
  expect(Number.parseFloat(getComputedStyle(input).marginBlockStart)).toBe(0)
  for (const selector of ['#native-mixed', '#native-mixed [data-step-process-body]', '#assistant-after']) {
    expect(getComputedStyle(mount.querySelector(selector)!).getPropertyValue('--dsh-chat-flow-gap').trim()).toBe('10px')
  }
  expect(['var(--dsh-chat-flow-gap)', '10px']).toContain(getComputedStyle(afterSeat).marginBlockStart)
  expect(getComputedStyle(mount.querySelector('#other-turn')!).getPropertyValue('--dsh-chat-flow-gap')).toBe('')
  expect(getComputedStyle(afterSeat).display).not.toBe('none')
  expect(getComputedStyle(mount.querySelector('#before-seat')!).display).toBe('none')
  expect(timeline.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(input.compareDocumentPosition(afterSeat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test.each(['steering', 'question-reply', 'question'] as const)('compact activity continues after %s and reopens with the same elapsed control', async boundary => {
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  stylesheet.dataset.timelineTest = ''
  document.head.append(stylesheet)
  document.documentElement.dataset.dshOutputRenderer = 'cards'
  const base = props({ blocks: [] })
  const first: ToolChatData = { root: {
    kind: 'tool-result', time: 10, seq: 10, callTime: 9, name: 'read', callId: 'first',
    call: null, content: [], subCalls: [], isError: false,
  } as ToolResultNode }
  const work: ToolChatData = { root: {
    ...first.root, time: 41, seq: 41, callTime: 40, name: 'bash', callId: 'later',
  } as ToolResultNode }
  const question: ToolChatData = { root: {
    phase: 'start', turn: 1, step: 1, time: 20, callId: 'ask', name: 'ask_user_question', argsRaw: '{}', subCalls: [],
  } as ToolChatData['root'] }
  const later: AssistantChatData = { status: 'settled', time: 30, turn: 1, step: 2, blocks: [
    { kind: 'text', text: '追加后的阶段旁白' }, { kind: 'tool-call', callId: 'later', name: 'bash', argsRaw: '{}' },
  ] }
  const inputKind = boundary === 'question' ? 'tool-call' : boundary
  const continuationKind = 'output-renderer-continuation'
  const rows = [
    { key: 'control', kind: 'turn-process', data: process(3) },
    { key: 'first', kind: 'tool-call', data: first },
    { key: 'input', kind: inputKind, data: question },
    { key: 'continuation', kind: continuationKind, data: { turn: 1, continuationId: 'continuation' } },
    { key: 'later-note', kind: 'assistant-step', data: later },
    { key: 'later-tool', kind: 'tool-call', data: work },
  ].map(row => ({ ...row, visibility: 'visible' }))
  const keys = rows.map(row => row.key)
  const tools = createSnapshotStore(boundary === 'question' ? [first, question, work] : [first, work])
  const assistants = createSnapshotStore([later])
  const empty = createSnapshotStore([])
  const chat = { nodes: { get: (key: string) => rows.find(row => row.key === key),
    turnDataSource: (_turn: number, kind: string) => kind === 'tool-call' ? tools : kind === 'assistant-step' ? assistants : empty,
  }, locations: { getTurn: () => keys } } as unknown as ChatSnapshot
  const show = (closed: boolean) => {
    const location = { kind: 'turn', turn: { ...base.node.location.turn, status: closed ? 'closed' : 'open',
      start: { time: 0 }, end: closed ? { time: 1800, data: { reason: { kind: 'completed' } } } : undefined } }
    const seat = (row: typeof rows[number]) => <TurnProcess {...({
      ...base, useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat),
      node: { ...base.node, ...row, location }, t: () => '秒',
    } as unknown as ComponentProps<typeof TurnProcess>)} />
    return <div data-slot="conversation.chat.flow">
      <div data-chat-turn="1" data-chat-flow-kind="turn-process" data-chat-node-key="control">{seat(rows[0]!)}</div>
      <div data-chat-turn="1" data-chat-flow-kind="tool-call" data-chat-node-key="first">原生前置工具</div>
      <div data-chat-turn="1" data-chat-flow-kind={inputKind} data-chat-node-key="input">
        <button data-tool={boundary === 'question' ? 'ask_user_question' : undefined} type="button">原生输入</button>
      </div>
      <div data-chat-turn="1" data-chat-flow-kind={continuationKind} data-chat-node-key="continuation">{seat(rows[3]!)}</div>
      <div data-chat-turn="1" data-chat-flow-kind="assistant-step" data-chat-node-key="later-note">原生阶段旁白</div>
      <div data-chat-turn="1" data-chat-flow-kind="tool-call" data-chat-node-key="later-tool">原生后续工具</div>
      {closed && <div data-chat-turn="1" data-chat-flow-kind="assistant-step" data-chat-node-key="answer">
        <div className="dsh-output-assistant" data-output-conclusion>最终答复</div>
      </div>}
    </div>
  }

  await render(show(false))
  const continuation = mount.querySelector('[data-chat-node-key="continuation"]')!
  const input = mount.querySelector('[data-chat-node-key="input"]')!
  const laterTool = mount.querySelector('[data-chat-node-key="later-tool"]')!
  expect(continuation.querySelector('[data-output-stage-note]')?.textContent).toBe('追加后的阶段旁白')
  expect(continuation.querySelector('.dsh-output-activity-group')).not.toBeNull()
  expect(input.compareDocumentPosition(continuation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(getComputedStyle(input).display).not.toBe('none')
  expect(getComputedStyle(laterTool).display).toBe('none')
  expect(mount.querySelectorAll('[data-output-live]')).toHaveLength(1)

  await render(show(true))
  const toggle = mount.querySelector<HTMLButtonElement>('[data-output-process-toggle]')!
  expect(mount.querySelectorAll('[data-output-process-toggle]')).toHaveLength(1)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(continuation.querySelector('.dsh-output-timeline-disclosure')?.getAttribute('aria-hidden')).toBe('true')
  expect(getComputedStyle(laterTool).display).toBe('none')
  expect(getComputedStyle(mount.querySelector('[data-chat-node-key="answer"]')!).display).not.toBe('none')
  await act(async () => toggle.click())
  expect(continuation.querySelector('.dsh-output-timeline-disclosure')?.getAttribute('data-open')).toBe('true')
  expect(continuation.querySelector('[data-output-stage-note]')?.textContent).toBe('追加后的阶段旁白')
  expect(continuation.querySelector('.dsh-output-activity-group > button')?.textContent).toBe('运行了命令')
})

test('a cross-session wait keeps the same expandable group and replaces the live title with its receipt', async () => {
  const inspectCall = vi.fn()
  const text = (key: keyof typeof zh) => zh[key]
  const tool = (name: string, time: number) => ({ phase: 'start', callId: name, name, time, subCalls: [] } as ToolChatData['root'])
  const settle = (call: ToolChatData['root'], meta?: ToolResultNode['meta']) => ({
    ...call, kind: 'tool-result', seq: call.time + 1, callTime: call.time, time: call.time + 1, content: [],
    isError: false, call: null, meta,
  } as ToolResultNode)
  const command = settle(tool('bash', 10))
  const sent = settle(tool('session_send', 20), { sessionBridge: { v: 1, op: 'send', status: 'accepted' } })
  const wait = tool('session_wait', 30)
  const show = (call: ToolChatData['root']) => {
    const timeline = projectTimeline([command, sent, call].map(root => ({ root })), [], [], [], null, true)
    return render(<TurnStageSummaries timeline={timeline} closed={false} activity={activeTimelineTitle(timeline, undefined, text)}
      renderResponse={() => null} renderImage={() => <span />} text={text} inspectCall={inspectCall} />)
  }
  await show(wait)
  const toggle = mount.querySelector<HTMLButtonElement>('.dsh-output-activity-group > button')!
  expect(mount.querySelectorAll('[data-output-live-title]')).toHaveLength(1)
  expect(toggle.querySelector('[data-output-live-title]')?.textContent).toBe('正在等待会话')
  expect(toggle.querySelector('[data-output-activity-icon="wait"]')).not.toBeNull()
  await act(() => toggle.click())
  const rows = () => [...mount.querySelectorAll<HTMLButtonElement>('button.dsh-output-activity-detail')]
  expect(rows().map(row => row.textContent)).toEqual(['运行命令', '已向会话发送消息', '正在等待会话'])
  expect(rows().map(row => row.querySelector('svg')?.dataset.outputActivityIcon)).toEqual(['command', 'send', 'wait'])
  await show(settle(wait, { sessionBridge: { v: 1, op: 'wait', status: 'input-required' } }))
  expect(mount.querySelector('.dsh-output-activity-group > button')).toBe(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(mount.querySelector('[data-output-live-title]')).toBeNull()
  expect(rows().at(-1)?.textContent).toBe('已等待会话 · 需要输入')
  await act(() => rows().at(-1)!.click())
  expect(inspectCall).toHaveBeenCalledExactlyOnceWith('session_wait')
})

test('a running tool takes over the bottom activity, keeps its disclosure, and settles in place', async () => {
  vi.useFakeTimers()
  try {
    const inspectCall = vi.fn()
    const base = { ...props({ blocks: [] }), inspectCall }
    const tools = createSnapshotStore<ToolChatData[]>([], { flush: 'sync' })
    const assistants = createSnapshotStore<AssistantChatData[]>([], { flush: 'sync' })
    const empty = createSnapshotStore([])
    const chat = { nodes: { turnDataSource: (_turn: number, kind: string) =>
      kind === 'tool-call' ? tools : kind === 'assistant-step' ? assistants : empty,
    } } as unknown as ChatSnapshot
    const source = {
      ...base, node: { ...base.node, kind: 'turn-process', data: process(null) },
      useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat),
    } as unknown as ComponentProps<typeof TurnProcess>
    await render(<TurnProcess {...source} />)
    const list = mount.querySelector('.dsh-output-timeline-entries')!
    const liveTitle = () => list.querySelector('[data-output-live-title]')
    expect(liveTitle()?.textContent).toBe('正在思考')
    expect(list.lastElementChild?.getAttribute('data-output-entry')).toBe('activity')
    expect(mount.querySelector('[data-output-live]')?.contains(liveTitle())).toBe(false)

    const args = (values: Record<string, string>) => ({
      textPrefix: (key: string, limit: number) => values[key]?.slice(0, limit), value: (key: string) => values[key],
    })
    const command = (callId: string, time: number, description: string, command: string) => ({
      phase: 'start', name: 'bash', callId, time, turn: 1, step: 1, argsRaw: '{}',
      args: args({ description, command }), subCalls: [],
    } as ToolChatData['root'])
    const finish = (call: ToolChatData['root'], time: number) => ({
      ...call, kind: 'tool-result', seq: time, time, callTime: call.time,
      content: [], isError: false, call: null,
    } as ToolResultNode)
    const first = command('check', 20, '检查入口', 'pwd')
    const script = "cat <<'EOF'\n  第一行\n\n  第二行\nEOF"
    const second = command('verify', 30, '核对输出间距', script)
    const opening: AssistantChatData = { status: 'settled', step: 1, turn: 1, time: 10, blocks: [
      { kind: 'text', text: '我先核对两项。' },
      { kind: 'tool-call', name: 'bash', callId: second.callId, argsRaw: '{}' },
    ] }
    await act(() => {
      assistants.set([opening])
      tools.set([{ root: finish(first, 25) }, { root: second }])
    })
    const button = list.querySelector<HTMLButtonElement>('.dsh-output-activity-group > button')!
    expect(liveTitle()?.textContent).toBe('正在运行命令 · 核对输出间距')
    expect(liveTitle()?.closest('button')).toBe(button)
    expect(list.querySelectorAll('[data-output-live-title]')).toHaveLength(1)
    expect(list.querySelector('[data-output-entry="activity"]')).toBeNull()
    await act(() => button.click())
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const commands = () => [...list.querySelectorAll('.dsh-output-activity-details .dsh-output-activity-detail > span')]
      .map(label => label.textContent)
    expect(commands()).toEqual(['pwd', "cat <<'EOF' 第一行 第二行 EOF"])
    expect(list.querySelector('.dsh-output-activity-details code')).toBeNull()
    const commandRows = list.querySelectorAll<HTMLButtonElement>('button.dsh-output-activity-detail')
    expect([...commandRows].map(row => row.querySelector('svg')?.getAttribute('data-output-activity-icon'))).toEqual(['command', 'command'])
    await act(() => commandRows[1]!.click())
    expect(inspectCall).toHaveBeenCalledExactlyOnceWith('verify')
    expect(second.args?.value?.('command')).toBe(script)

    const revised = command('verify', 30, '核对报告行数', script)
    await act(() => tools.set([{ root: finish(first, 25) }, { root: revised }]))
    await act(() => vi.advanceTimersByTime(899))
    expect(liveTitle()?.textContent).toBe('正在运行命令 · 核对输出间距')
    await act(() => vi.advanceTimersByTime(1))
    expect(liveTitle()?.textContent).toBe('正在运行命令 · 核对报告行数')

    const settled = finish(revised, 40)
    await act(() => tools.set([{ root: finish(first, 25) }, { root: settled }]))
    expect(liveTitle()?.textContent).toBe('正在运行命令 · 核对报告行数')
    expect(list.querySelector('.dsh-output-activity-group > button')).toBe(button)
    await act(() => assistants.set([opening, { ...opening, step: 2, time: 50, blocks: [
      { kind: 'text', text: '工具已经检查完。' },
      { kind: 'tool-call', name: 'read', callId: 'next', argsRaw: '{}' },
    ] }, { status: 'running', step: 3, turn: 1, time: 60, blocks: [
      { kind: 'reasoning', text: '**复验截图**\n\n长段落保持在原始思考中。' },
    ] }]))
    expect(liveTitle()).toBeNull()
    expect(list.querySelector('.dsh-output-activity-group > button')).toBe(button)
    expect(button.textContent).toBe('运行了 2 次命令')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(commands()).toEqual(['pwd', "cat <<'EOF' 第一行 第二行 EOF"])
    await act(() => vi.advanceTimersByTime(600))
    expect(list.lastElementChild?.getAttribute('data-output-entry')).toBe('activity')
    expect(liveTitle()?.textContent).toBe('复验截图')
  } finally {
    vi.useRealTimers()
  }
})

test('ten consecutive image reads share a collapsible strip with one native viewer per thumbnail', async () => {
  const open = vi.fn()
  const base = props({ blocks: [], renderMessageImages: ({ images }) => {
    const id = images[0].attachment.attachmentId
    return <button data-variant="single" onClick={() => open(id)}>{id}</button>
  } })
  const photos = Array.from({ length: 10 }, (_, i) => ({ root: {
    kind: 'tool-result', name: 'read_image', callId: 'read-' + i, time: 200 + i, seq: i,
    content: [{ type: 'text', text: '<path>photo.png</path>\n<type>image</type>\n<content>\nPNG\n</content>' },
      { type: 'image', attachment: { attachmentId: 'img-' + i, mediaType: 'image/png',
        width: i === 3 ? 1100 : 390, height: 780, bytes: 1024 } }], subCalls: [],
  } as unknown as ToolResultNode }))
  const tools = createSnapshotStore<ToolChatData[]>(photos)
  const empty = createSnapshotStore([])
  const chat = { nodes: { turnDataSource: (_turn: number, kind: string) => kind === 'tool-call' ? tools : empty } } as unknown as ChatSnapshot
  const show = (closed: boolean) => <TurnProcess {...({
    ...base, node: { ...base.node, kind: 'turn-process', data: process(2), location: { kind: 'turn', turn: {
      ...base.node.location.turn, status: closed ? 'closed' : 'open', start: { time: 100 },
      end: closed ? { time: 2500, data: { reason: { kind: 'completed' } } } : undefined,
    } } }, useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat), t: () => '秒',
  } as ComponentProps<typeof TurnProcess>)} />
  await render(show(false))
  expect(mount.querySelectorAll('[data-output-entry="image"]')).toHaveLength(1)
  const strip = mount.querySelector<HTMLElement>('[data-output-image-strip]')!
  expect(strip.hasAttribute('data-output-media-card')).toBe(false)
  const title = strip.querySelector<HTMLButtonElement>('.dsh-output-image-caption')!
  expect(title.textContent).toBe('已查看 10 张图像')
  expect(title.getAttribute('aria-expanded')).toBe('true')
  const thumbs = strip.querySelectorAll<HTMLButtonElement>('.dsh-output-image-gallery button')
  expect(Array.from(thumbs, t => t.textContent)).toEqual(photos.map((_, i) => 'img-' + i))
  await act(async () => thumbs[9].click())
  expect(open).toHaveBeenCalledWith('img-9')
  await act(async () => title.click())
  await render(show(true))
  expect(mount.querySelector('[data-output-image-strip]')).toBe(strip)
  expect(title.getAttribute('aria-expanded')).toBe('false')
  expect(thumbs[0].closest('[inert]')).not.toBeNull()
  await act(async () => title.click())
  expect(thumbs[0].closest('[inert]')).toBeNull()
})
