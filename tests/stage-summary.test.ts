import { expect, test } from 'vitest'
import type { AssistantChatData, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { publicProgress, stageSummaries } from '../src/client/stage-summary.ts'
import { zh } from '../src/client/locales.ts'
import type { Translate } from '../src/client/locales.ts'

const text: Translate = key => zh[key]

function result(id: string, name: string, time: number, options: { file?: string; bad?: boolean; sources?: number } = {}): ToolChatData {
  const args = { textPrefix: (key: string) => key === 'file_path' ? options.file : undefined }
  return { root: {
    kind: 'tool-result', callId: id, name, time, args, call: null, seq: time, callTime: time - 10,
    isError: !!options.bad, content: [], subCalls: [],
    meta: options.sources === undefined ? undefined : { sources: Array.from({ length: options.sources }, () => ({})) },
  } as ToolResultNode }
}

function assistant(step: number, time: number, value: string): AssistantChatData {
  return { status: 'settled', turn: 1, step, time, blocks: [
    { kind: 'reasoning', text: 'Fixture private reasoning' },
    { kind: 'text', text: value },
    { kind: 'tool-call', name: 'read', callId: 'read', argsRaw: '{}' },
  ] }
}

test('a milestone describes recorded search results and groups silent tool calls by their outcomes', () => {
  const search = result('search', 'web_search', 100, { sources: 5 })
  const first = result('one', 'read', 200, { file: '/tmp/example/README.md' })
  const second = result('two', 'read', 300, { file: '/tmp/example/Assistant.tsx' })
  const failure = result('three', 'read', 400, { bad: true, file: '/tmp/example/missing.md' })
  expect(stageSummaries([search, first, second], [], false, null, text)).toEqual([
    { id: 'tool:search', afterCallId: 'search', text: '搜索返回了 5 条来源。' },
  ])
  expect(stageSummaries([search, first, second, failure], [], false, null, text).at(-1)).toEqual({
    id: 'tool:three', afterCallId: 'three', text: '已读取 README.md、Assistant.tsx。有 1 次工具操作未完成。',
  })
})

test('public small summaries retain their full wording and final or rich replies stay outside the overview', () => {
  const note = assistant(2, 250, '已经找到入口。接着核对保存结果。')
  const final = assistant(3, 500, '这是最后的正文。')
  expect(stageSummaries([], [note, final], true, 3, text)).toEqual([
    { id: 'assistant:2', text: '已经找到入口。接着核对保存结果。' },
  ])
  expect(publicProgress(assistant(4, 700, '打开[报告](https://example.com)看结果。'))).toBeUndefined()
  expect(publicProgress(assistant(5, 900, 'x'.repeat(421)))).toBeUndefined()
})

test('parallel results keep later summaries below the previous native tool anchor', () => {
  const tools = [
    result('slow-search', 'web_search', 9200, { sources: 2 }),
    result('one', 'read', 100, { file: 'one.md' }),
    result('two', 'read', 200, { file: 'two.md' }),
    result('three', 'read', 300, { file: 'three.md' }),
  ]
  const stages = stageSummaries(tools, [], false, null, text)
  expect(stages.map(stage => stage.afterCallId)).toEqual(['three', 'three'])
})
