// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import type { ComponentProps, ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import type { AssistantChatData, ChatSnapshot, ToolChatData } from '@deepseek-ai/dsh-client-ui-chat/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Assistant } from '../src/client/Assistant.tsx'
import { TurnProcess } from '../src/client/TurnProcess.tsx'
import { DEFAULTS, type Layout, type SummaryMode } from '../src/preferences.ts'
import { zh } from '../src/client/locales.ts'

const styles = readFileSync(resolve('src/client/styles.css'), 'utf8')

vi.mock('../src/client/stream.tsx', () => ({ StreamMarkdown: ({ text }: { text: string }) => <p>{text}</p> }))
vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({ JsonBlock: ({ label }: { label: string }) => <pre>{label}</pre> }))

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
  await render(<Assistant {...props({ turnProcess: process(2), blocks: [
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
  await render(<Assistant {...props({ turnProcess: process(2), blocks: [{ kind: 'text', text: '只含结论。' }] })} />)
  const root = mount.querySelector<HTMLElement>('.dsh-output-assistant')!
  expect(root.getAttribute('data-output-conclusion')).toBe('true')
  expect(mount.querySelector('[data-output-process-toggle]')).toBeNull()
  expect(root.querySelector('.dsh-output-thinking')).toBeNull()
  expect(root.querySelector('.dsh-output-answer')?.textContent).toContain('只含结论。')
})

test('a pure final answer also has no process control', async () => {
  await render(<Assistant {...props({ turnProcess: process(2, { toolCallCount: 0, messageCount: 0, inlineReasoning: false }),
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

test('the elapsed control folds search and other process groups in its own Turn and chat flow', async () => {
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  document.head.append(stylesheet)
  document.documentElement.setAttribute('data-dsh-output-renderer', 'cards')
  const finalProps = props({ turnProcess: process(2), blocks: [{ kind: 'text', text: '最终结论。' }] })
  const emptySource = createSnapshotStore<readonly never[]>([])
  const chat = { nodes: { turnDataSource: () => emptySource } } as unknown as ChatSnapshot
  const caption = (layout: Layout) => <TurnProcess {...{
    ...finalProps,
    node: { ...finalProps.node, kind: 'turn-process', data: process(2), location: { kind: 'turn', turn: {
      ...finalProps.node.location.turn, status: 'closed', start: { time: 1000 }, end: { time: 3300, data: { reason: { kind: 'stop' } } },
    } } },
    useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat),
    t: () => '秒',
    useOutputPreferences: selector => selector({ value: { ...DEFAULTS, layout }, status: 'ready', ready: true, writable: true, saving: false, error: false }),
  } as ComponentProps<typeof TurnProcess>} />
  const view = (layout: Layout) => <>
    <div data-slot="conversation.chat.flow">
      <div id="user-input" data-chat-turn="1" data-chat-flow-kind="user">用户补充</div>
      <div data-chat-turn="1" data-chat-flow-kind="turn-process"><div data-slot="conversation.chat.node">{caption(layout)}</div></div>
      <div id="early-group" data-chat-turn="1" data-chat-group-key="early" data-step-process="true">
        <div>过程分组一</div><div data-step-process-body="true">
          <div data-chat-turn="1" data-chat-flow-kind="assistant-step"><Assistant {...props({
            layout, step: 1, turnProcess: process(2), blocks: [{ kind: 'text', text: '中间回复。' }],
          })} /></div>
          <div data-chat-turn="1" data-chat-flow-kind="tool-call">早期工具</div>
        </div>
      </div>
      <div id="tool-only-group" data-chat-turn="1" data-chat-group-key="tools" data-step-process="true">
        <div>过程分组二</div><div data-step-process-body="true">
          <div data-chat-turn="1" data-chat-flow-kind="tool-call">独立工具</div>
        </div>
      </div>
      <div id="search-group" data-chat-turn="1" data-chat-group-key="search" data-step-process="true">
        <div>搜索分组</div><div data-step-process-body="true">
          <div id="visible-search" data-chat-turn="1" data-chat-flow-kind="tool-call"><div className="dsh-output-websearch">搜索来源</div></div>
        </div>
      </div>
      <div data-chat-turn="1" data-chat-group-key="answer">
        <div>最终分组</div><div data-step-process-body="true">
          <div id="answer" data-chat-turn="1" data-chat-flow-kind="assistant-step"><Assistant {...finalProps} useOutputPreferences={selector =>
            selector({ value: { ...DEFAULTS, layout }, status: 'ready', ready: true, writable: true, saving: false, error: false })} /></div>
        </div>
      </div>
      <div id="other-turn" data-chat-turn="2" data-chat-flow-kind="tool-call">运行中的另一轮</div>
    </div>
    <div data-slot="conversation.chat.flow">
      <div id="other-session" data-chat-turn="1" data-chat-flow-kind="tool-call">另一个会话</div>
    </div>
  </>
  const display = (id: string) => getComputedStyle(mount.querySelector(`#${id}`)!).display
  try {
    await render(view('cards'))
    const toggle = mount.querySelector<HTMLButtonElement>('[data-output-process-toggle]')!
    expect(toggle.textContent).toBe('用时 2秒')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    for (const id of ['early-group', 'tool-only-group', 'search-group']) expect(display(id), id).toBe('none')
    for (const id of ['user-input', 'answer', 'other-turn', 'other-session']) {
      expect(display(id), id).not.toBe('none')
    }
    await act(() => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    for (const id of ['early-group', 'tool-only-group', 'search-group', 'visible-search']) {
      expect(display(id), id).not.toBe('none')
    }
    await act(() => toggle.click())
    expect(display('search-group')).toBe('none')
    document.documentElement.setAttribute('data-dsh-output-renderer', 'reader')
    await render(view('reader'))
    expect(display('early-group')).not.toBe('none')
    expect(display('tool-only-group')).not.toBe('none')
  } finally {
    stylesheet.remove()
    document.documentElement.removeAttribute('data-dsh-output-renderer')
  }
})

test('the native running row stays above expanded work and keeps live replies and questions available', async () => {
  const stylesheet = document.createElement('style')
  stylesheet.textContent = styles
  document.head.append(stylesheet)
  document.documentElement.setAttribute('data-dsh-output-renderer', 'cards')
  const display = (id: string) => getComputedStyle(mount.querySelector(`#${id}`)!).display
  const order = (id: string) => Number(getComputedStyle(mount.querySelector(`#${id}`)!).order)
  const runningTool = (name: string, fields: Record<string, string>): ToolChatData => ({
    root: {
      phase: 'start', callId: name, name, turn: 1, step: 2, time: 100, subCalls: [],
      argsRaw: JSON.stringify(fields),
      args: { textPrefix: (key: string, limit: number) => fields[key]?.slice(0, limit) },
    } as ToolChatData['root'],
  })
  const reads = runningTool('read', { file_path: '/workspace/src/Assistant.tsx' })
  const tools = createSnapshotStore<readonly ToolChatData[]>([reads])
  const assistants = createSnapshotStore<readonly AssistantChatData[]>([])
  const chat = { nodes: { turnDataSource: (_turn: number, kind: string) =>
    kind === 'tool-call' ? tools : assistants } } as unknown as ChatSnapshot
  const view = (stopped: boolean, mode: SummaryMode = 'along') => {
    const answer = props({ status: stopped ? 'interrupted' : 'running', closedFinalStep: stopped,
      turnProcess: process(2, { answerStep: null }), blocks: [{ kind: 'text', text: '已经生成的正文。' }] })
    const caption = {
      ...answer,
      node: { ...answer.node, kind: 'turn-process', data: process(2), location: { kind: 'turn', turn: {
        ...answer.node.location.turn, start: { time: Date.now() - 2000 },
        end: stopped ? { time: Date.now(), data: { reason: { kind: 'aborted' } } } : undefined,
      } } },
      useChat: (select: (snapshot: ChatSnapshot) => unknown) => select(chat),
      useOutputPreferences: selector => selector({
        value: { ...DEFAULTS, layout: 'cards', summaryMode: mode }, status: 'ready',
        writable: true, ready: true, saving: false, error: false,
      }),
      t: () => '秒',
    } as ComponentProps<typeof TurnProcess>
    return <div data-slot="conversation.chat.flow">
      <div id="history" data-chat-turn="0" data-chat-flow-kind="assistant-step">历史消息</div>
      <div id="prompt" data-chat-turn="1" data-chat-flow-kind="user">用户问题</div>
      <div id="context" data-chat-turn="1" data-chat-flow-kind="context">本轮上下文</div>
      <div data-chat-turn="1" data-chat-flow-kind="turn-process"><TurnProcess {...caption} /></div>
      <div id="past-tools" data-chat-turn="1" data-chat-group-key="past">
        <div data-chat-turn="1" data-chat-flow-kind="tool-call">旧工具结果</div>
      </div>
      <div id="pending-group" data-chat-turn="1" data-chat-group-key="pending">
        <div id="question" data-chat-turn="1" data-chat-flow-kind="tool-call">
          <button data-tool="ask_user_question" data-state={stopped ? 'stopped' : 'running'}>回答问题</button>
        </div>
        <div id="neighbour" data-chat-turn="1" data-chat-flow-kind="tool-call">同组普通工具</div>
      </div>
      <div id="reply" data-chat-turn="1" data-chat-flow-kind="assistant-step"><Assistant {...answer} /></div>
      {stopped && <div id="notice" data-chat-turn="1" data-chat-flow-kind="turn-error" data-turn-process-member>宿主诊断</div>}
      {!stopped && <div id="running-footer" data-chat-running=""><span role="status">深度求索中</span>
        <span aria-hidden="true" /><span id="native-clock">深度求索中，用时 2 秒 ···</span>
      </div>}
      <div id="queued">排队消息</div>
    </div>
  }
  vi.useFakeTimers()
  try {
    await render(view(false))
    const toggle = mount.querySelector<HTMLButtonElement>('[data-output-process-toggle]')!
    expect(toggle).not.toBeNull()
    expect(toggle.parentElement?.id).toBe('native-clock')
    expect(display('native-clock')).not.toBe('none')
    const clock = mount.querySelector('#native-clock')!
    expect(clock.textContent).toBe('深度求索中，用时 2 秒 ···')
    expect(clock.nextElementSibling).toMatchObject({ className: 'dsh-output-live-note' })
    expect(clock.nextElementSibling?.textContent).toBe('正在读取文件 · Assistant.tsx')
    await act(() => tools.set([reads, runningTool('bash', {
      description: '核对本地输出', command: 'fixture-private-command-text',
    })]))
    await act(() => vi.advanceTimersByTime(950))
    expect(clock.nextElementSibling?.textContent).toBe('正在运行命令 · 核对本地输出')
    await act(() => assistants.set([{ status: 'settled', turn: 1, step: 2, time: 100,
      blocks: [{ kind: 'reasoning', text: 'fixture-private-reasoning' },
        { kind: 'text', text: '接下来核对结果。' }, { kind: 'tool-call', name: 'bash', callId: 'bash', argsRaw: '{}' }],
    }]))
    await act(() => vi.advanceTimersByTime(950))
    expect(clock.nextElementSibling?.textContent).toBe('接下来核对结果。')
    await render(view(false, 'recap'))
    expect(clock.querySelector('[data-output-process-toggle]')).toBe(toggle)
    expect(clock.nextElementSibling?.getAttribute('data-summary-view')).toBe('recap')
    expect(clock.parentElement?.querySelector(':scope > span:last-of-type:not([role], [aria-hidden])')).toBe(clock)
    await render(view(false))
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(display('past-tools')).toBe('none')
    expect(display('neighbour')).toBe('none')
    expect(display('pending-group')).not.toBe('none')
    expect(display('question')).not.toBe('none')
    expect(display('reply')).not.toBe('none')
    expect(order('running-footer')).toBe(0)

    await act(() => toggle.click())
    expect(display('past-tools')).not.toBe('none')
    expect(order('running-footer')).toBeGreaterThan(order('history'))
    expect(order('running-footer')).toBeGreaterThan(order('prompt'))
    for (const id of ['context', 'past-tools', 'pending-group', 'reply', 'queued']) {
      expect(order(id)).toBeGreaterThan(order('running-footer'))
    }
    await render(view(true))
    const stoppedToggle = mount.querySelector<HTMLButtonElement>('[data-output-process-toggle]')!
    expect(stoppedToggle.closest('[data-chat-flow-kind]')?.getAttribute('data-chat-flow-kind')).toBe('turn-process')
    expect(stoppedToggle.getAttribute('aria-expanded')).toBe('true')
    expect(stoppedToggle.textContent).toContain(zh.stopped)
    expect(order('past-tools')).toBe(0)
    await act(() => stoppedToggle.click())
    expect(display('past-tools')).toBe('none')
    expect(display('pending-group')).toBe('none')
    expect(display('reply')).not.toBe('none')
    expect(display('notice')).not.toBe('none')
  } finally {
    vi.useRealTimers()
    stylesheet.remove()
    document.documentElement.removeAttribute('data-dsh-output-renderer')
  }
})
