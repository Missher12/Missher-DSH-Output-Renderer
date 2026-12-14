import { expect, test } from 'vitest'
import type { AssistantChatData, ChatNode, ChatNodeStore, ToolCallBlock, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { splitTurnTimeline, createTimelineProjector, projectTimeline, turnAnswerStep } from '../src/client/stage-summary.ts'
import { CONTINUATION_NODE, continuationDefinition } from '../src/client/turn-continuations.ts'
import { PROGRESS_TOOL } from '../src/progress-report.ts'

function result(id: string, name: string, time: number, extra: Partial<ToolResultNode> = {}): ToolChatData {
  return { root: {
    kind: 'tool-result', seq: time, time: time + 30, callTime: time, call: null, callId: id,
    name, content: [], subCalls: [], isError: false, ...extra,
  } as ToolResultNode }
}

function step(step: number, time: number, blocks: AssistantChatData['blocks'],
  status: AssistantChatData['status'] = 'settled'): AssistantChatData {
  return { turn: 1, step, time, status, blocks }
}

function context(time: number): ChatNode<'context'>['data'] {
  return { kind: 'context', time, seq: time, producer: { name: 'time-context' }, content: [] } as ChatNode<'context'>['data']
}

function* words<Value>(alphabet: readonly Value[], length: number): Generator<Value[]> {
  if (length === 0) { yield []; return }
  for (const prefix of words(alphabet, length - 1)) {
    for (const value of alphabet) yield [...prefix, value]
  }
}

test('every short event sequence keeps chronological order and exactly one group per maximal tool run', () => {
  const alphabet = ['read', 'bash', 'image', 'error', 'public', 'report', 'context', 'thinking'] as const
  for (const word of words(alphabet, 4)) {
    const tools: ToolChatData[] = []
    const steps: AssistantChatData[] = []
    const contexts: ChatNode<'context'>['data'][] = []
    const expected: string[][] = []
    let group: string[] | undefined
    let systemCount = 0
    for (const [index, event] of word.entries()) {
      const time = index + 1
      if (event === 'context' || event === 'thinking') {
        if (event === 'context') contexts.push(context(time))
        else steps.push(step(time, time, [{ kind: 'reasoning', text: '隐藏的推理' }]))
        systemCount++
        continue
      }
      const id = String(time)
      if (event === 'read' || event === 'bash') {
        if (!group) expected.push(group = ['group'])
        group.push(id)
        tools.push(result(id, event, time))
        continue
      }
      group = undefined
      if (event === 'public') {
        steps.push(step(time, time, [{ kind: 'text', text: '可以查看 **这段** 结果。' },
          { kind: 'tool-call', name: 'read', callId: id, argsRaw: '{}' }]))
      } else if (event === 'report') {
        tools.push(result(id, PROGRESS_TOOL, time, { meta: { stageProgress: { message: '已确认入口。' } } }))
      } else {
        tools.push(result(id, event === 'image' ? 'read_image' : 'bash', time, { isError: event === 'error' }))
      }
      expected.push(event === 'public' ? ['note', 'step:' + id]
        : [event === 'report' ? 'note' : event, 'tool:' + id])
    }
    const settled = projectTimeline(tools.reverse(), steps.reverse(), contexts.reverse(), [], null, false)
    const live = projectTimeline(tools, steps, contexts, [], null, true)
    expect(settled.entries.map(entry => entry.kind === 'group'
      ? ['group', ...entry.calls.map(call => call.callId)] : [entry.kind, entry.id]), word.join(' ')).toEqual(expected)
    expect(live).toEqual(settled)
    expect(live.system).toHaveLength(systemCount)
    expect(new Set(live.entries.map(entry => entry.id)).size).toBe(live.entries.length)
  }
})

test('replacing one live step matches a fresh projection across edits, ties and settlement', () => {
  const content = [
    [],
    [{ kind: 'reasoning', text: '细节一' }],
    [{ kind: 'reasoning', text: '细节二' }, { kind: 'text', text: '前缀。' }],
    [{ kind: 'reasoning', text: '细节三' }, { kind: 'text', text: '前缀。全文。' }],
    [{ kind: 'text', text: '中间的段落' }, { kind: 'tool-call', callId: 'r', name: 'read', argsRaw: '{}' }],
  ] satisfies AssistantChatData['blocks'][]
  const tools = [result('r', 'read', 2), result('c', 'bash', 3), result('i', 'read_image', 3), result('e', 'bash', 4)]
  const system = [context(3)]
  const prior = step(1, 1, [{ kind: 'reasoning', text: '较早的步骤' }])
  const retries: [] = []
  for (const [first, second, third] of words(content, 3)) {
    for (const time of [2, 3, 4]) {
      const project = createTimelineProjector()
      for (const blocks of [first!, second!, third!]) {
        const args = [tools, [prior, step(2, time, blocks, 'running')], system, retries, null, true] as const
        expect(project(...args)).toEqual(projectTimeline(...args))
      }
      const args = [tools, [prior, step(2, time, third!)], system, retries, 2, false] as const
      expect(project(...args)).toEqual(projectTimeline(...args))
    }
  }
})

test('the live cache keeps history by identity and rechecks a mutable pending call', () => {
  const work = [result('a', 'read', 1), result('b', 'bash', 2)]
  const empty: [] = []
  const project = createTimelineProjector()
  const thinking = (text: string) => [step(1, 3, [{ kind: 'reasoning', text }], 'running')]
  const first = project(work, thinking('开始'), empty, empty, null, true)
  const next = project(work, thinking('已经开始'), empty, empty, null, true)
  expect(next.entries).toBe(first.entries)
  expect(next.system[0]?.text).toBe('已经开始')

  let command = 'printf OK'
  const pending = { root: { phase: 'start', callId: 'pending', time: 4, name: 'bash',
    args: { value: () => command }, subCalls: [] } as ToolCallBlock }
  const running = [...work, pending]
  expect(project(running, thinking('运行'), empty, empty, null, true).entries).toHaveLength(1)
  command = 'ego-browser nodejs'
  expect(project(running, thinking('更新'), empty, empty, null, true).entries.map(entry => entry.kind))
    .toEqual(['group', 'browser'])
})

test('an interaction at any position keeps every later node in its native seat', () => {
  const boundaryKinds = ['steering', 'question-reply', 'direct-question', 'nested-question'] as const
  for (const kind of boundaryKinds) {
    for (let index = 0; index <= 6; index++) {
      const tools = Array.from({ length: 6 }, (_, position) => result(String(position), 'read', position))
      const boundary = {
        key: 'boundary', visibility: 'visible', kind: kind.endsWith('question') ? 'tool-call' : kind,
        data: kind === 'nested-question' ? result('wrapper', 'batch', 10, {
          subCalls: [result('ask', 'ask_user_question', 11).root],
        }) : result('ask', 'ask_user_question', 10),
      }
      const rows = tools.map((data, position) => ({ key: String(position), kind: 'tool-call', data, visibility: 'visible' }))
      rows.splice(index, 0, boundary)
      const store = { get: (key: string) => rows.find(row => row.key === key) } as unknown as ChatNodeStore
      const keys = rows.map(row => row.key)
      const prefix = splitTurnTimeline(store, keys)
      expect(prefix?.boundaryKey).toBe('boundary')
      expect(prefix?.keys).toEqual(keys.slice(0, index))
      expect([...prefix!.data]).toEqual(tools.slice(0, index))
    }
  }
})

test('the answer step is selected once with or without an explicit old-host answer index', () => {
  const blocks = [
    { kind: 'text', text: '最终答案' }, { kind: 'text', text: '   ' },
    { kind: 'reasoning', text: '内部内容' }, { kind: 'tool-call', callId: 'work', name: 'read', argsRaw: '{}' },
  ] satisfies AssistantChatData['blocks']
  for (const ending of words(blocks, 3)) {
    const last = step(7, 20, ending)
    const expected = ending.some(block => block.kind === 'text' && block.text.trim()) ? 7 : null
    expect(turnAnswerStep(null, last)).toBe(expected)
    expect(turnAnswerStep(undefined, last)).toBe(expected)
    expect(turnAnswerStep(5, last)).toBe(5)
    const closing = projectTimeline([], [step(5, 10, [{ kind: 'text', text: 'Earlier' }]), last], [], [], expected, false)
    expect(closing.entries.some(entry => entry.id === 'step:7')).toBe(false)
  }
})

test('a late native reply still has a continuation after the reply', () => {
  const turn = { turn: 1 }
  const location = { kind: 'step', turn, step: { step: 4 } } as Parameters<typeof continuationDefinition.start>[1]['location']
  const event = { type: 'assistant/message', seq: 42, data: { turn: 1, step: 4 } }
  const candidate = continuationDefinition.match['assistant/message'](event)
  expect(candidate).toEqual({ id: 'assistant:1:4', role: 'start' })
  const reply = { event: { type: 'user/message', seq: 34, data: { source: { kind: 'user-question-reply' } } }, location }
  const start = { event, location }
  const reader = { previous: (kind: string) => kind === 'user-question-reply' ? { matches: [reply] } : undefined }
  const state = continuationDefinition.start({}, start, reader)
  const build = continuationDefinition.buildViewNode
  expect(build({ key: 'continue-late', id: candidate!.id, start, state })).toMatchObject({
    kind: CONTINUATION_NODE, anchorSeq: 34.01, location,
  })
  const laterStep = { ...location, step: { step: 5 } }
  const nextMatch = { event: { ...event, seq: 55, data: { turn: 1, step: 5 } }, location: laterStep }
  const nextState = continuationDefinition.start({}, nextMatch, reader)
  expect(build({ key: 'not-another', id: 'assistant:1:5', start: nextMatch, state: nextState })).toBeNull()
})

test('only contiguous successful image previews share a strip, in call order and before timeline filtering', () => {
  const image = (n: number) => ({ type: 'image' as const, attachment: {
    attachmentId: String(n), mediaType: 'image/png' as const, width: 390, height: 780, bytes: 1000,
  } })
  const view = (n: number, count = 1) => result(String(n), 'read_image', n,
    { content: Array.from({ length: count }, (_, i) => image(n + i)) })
  const run = [view(1), view(2), view(3), view(4)]
  const project = (items: ToolChatData[], steps: AssistantChatData[] = []) =>
    projectTimeline([...items].reverse(), steps, [context(2)], [], null, false).entries
  expect(project(run.slice(0, 3))).toHaveLength(3)
  for (const items of [run, [view(1, 4)], [view(1, 2), view(3, 2)]]) {
    const entries = project(items)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ id: 'tool:1', strip: [1, 2, 3, 4].map(n => image(n).attachment) })
  }
  for (const boundary of [
    result('tool', 'read', 5), result('failed', 'read_image', 5, { isError: true }),
    result('empty', 'read_image', 5), result('diagnostic', 'read_image', 5,
      { content: [image(5), { type: 'text', text: '图片仅部分加载' }] }),
    { root: { name: 'read_image', time: 5, callId: 'pending', phase: 'running' } as ToolCallBlock },
  ]) {
    const entries = project([...run, boundary, view(6), view(7)])
    expect(entries.map(e => e.id)).toEqual(['tool:1', expect.any(String), 'tool:6', 'tool:7'])
  }
  expect(project([...run, view(6, 4)], [step(5, 5, [{ kind: 'text', text: '下一组' }])])
    .map(e => e.id)).toEqual(['tool:1', 'step:5', 'tool:6'])
})
