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
import { LiveTurnProgress } from '../src/client/LiveTurnProgress.tsx'
import { useActivityNote } from '../src/client/TurnStageSummaries.tsx'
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

test('one timeline sits above the live indicator and reopens with the same entries and a separate system disclosure', async () => {
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  stylesheet.dataset.timelineTest = ''
  document.head.append(stylesheet)
  document.documentElement.dataset.dshOutputRenderer = 'cards'
  const base = props({ blocks: [] })
  const read: ToolChatData = { root: { kind: 'tool-result', time: 300, seq: 3, callTime: 290,
    callId: 'read-1', name: 'read', call: null, isError: false, content: [], subCalls: [],
  } as ToolResultNode }
  const search: ToolChatData = { root: { kind: 'tool-result', time: 340, seq: 4, callTime: 330, callId: 'search-1',
    name: 'web_search', call: { name: 'web_search', argsRaw: '{"query":"输出"}' }, isError: false, content: [], subCalls: [],
    meta: { sources: [{ url: 'https://example.com/report', title: '核对报告' }], truncated: false },
  } as ToolResultNode }
  const tools = createSnapshotStore([read, search])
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
      {closed ? <Assistant {...props({ closedFinalStep: true, turnProcess: process(2), blocks: [{ kind: 'text', text: '最终答复。' }] })} />
        : <div data-chat-running>宿主原生运行状态</div>}
    </div>
  </>
  await render(view(false))
  const timeline = mount.querySelector('[data-output-timeline]')!
  const answer = timeline.querySelector('[data-output-stage-note]')!
  const group = timeline.querySelector('.dsh-output-activity-group button')!
  const live = timeline.querySelector('[data-output-live]')!
  expect(answer.textContent).toBe('我先核对配置。')
  expect(group.textContent).toBe('已读取 1 个文件，已搜索网页')
  expect(live).toBe(timeline.lastElementChild)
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
  const body = document.getElementById(elapsed.getAttribute('aria-controls')!)!
  expect(body.hasAttribute('inert')).toBe(true)
  expect(mount.querySelector('.dsh-output-assistant[data-output-conclusion]')?.textContent).toContain('最终答复。')
  await act(() => elapsed.click())
  expect(body.hasAttribute('inert')).toBe(false)
  expect([...timeline.querySelectorAll('[data-output-entry]')]).toEqual(entries)
  expect(timeline.querySelector('a[href="https://example.com/report"]')).toBeNull()
  await act(() => (group as HTMLButtonElement).click())
  const searchButton = timeline.querySelector<HTMLButtonElement>('.dsh-output-websearch-pill')!
  expect(searchButton).not.toBeNull()
  await act(() => searchButton.click())
  expect(timeline.querySelector('a[href="https://example.com/report"]')?.textContent).toContain('核对报告')
  const drawer = timeline.querySelector<HTMLButtonElement>('.dsh-output-system-drawer > button')!
  expect(drawer.textContent).toBe('查看已折叠的 2 条系统上下文与原始思考')
  expect(drawer.getAttribute('aria-expanded')).toBe('false')
  expect(body.textContent).not.toContain('运行上下文详情')
  await act(() => drawer.click())
  expect(timeline.textContent).toContain('runtime-context')
  expect(timeline.querySelector('.dsh-output-system-drawer details[open]')).toBeNull()
  expect(styles).not.toMatch(/(?:reading-)?order:\s*[12];|padding-inline-start:\s*20px/u)
})

test('the live status keeps its previous text throughout a 900 ms burst', async () => {
  function Activity({ text }: { text: string }) {
    return <LiveTurnProgress activity={useActivityNote(text)} t={() => '秒'} text={key => zh[key]} />
  }
  vi.useFakeTimers()
  try {
    await render(<Activity text="读取记录" />)
    const status = mount.querySelector('[role="status"]')!
    const indicator = mount.querySelector('.dsh-output-live-indicator')
    expect(indicator).not.toBeNull()
    expect(indicator?.textContent).toContain(zh.activityLive)
    expect(indicator?.nextElementSibling).toBe(status)
    await render(<Activity text="读取图片" />)
    expect(status.textContent).toBe('读取记录')
    await act(() => vi.advanceTimersByTime(450))
    await render(<Activity text="运行校验" />)
    expect(mount.querySelector('[role="status"]')).toBe(status)
    await act(() => vi.advanceTimersByTime(449))
    expect(status.textContent).toBe('读取记录')
    await act(() => vi.advanceTimersByTime(1))
    expect(status.textContent).toBe('运行校验')
  } finally {
    vi.useRealTimers()
  }
})
