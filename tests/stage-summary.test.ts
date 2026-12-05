import { expect, test } from 'vitest'
import type { AssistantChatData, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { publicProgress, stageSummaries } from '../src/client/stage-summary.ts'
import { PROGRESS_TOOL } from '../src/progress-report.ts'
import { zh } from '../src/client/locales.ts'
import type { Translate } from '../src/client/locales.ts'

const text: Translate = key => zh[key]

function result(id: string, name: string, time: number, options: { file?: string; bad?: boolean; sources?: number;
  description?: string; duration?: number; meta?: unknown; content?: ToolResultNode['content'] } = {}): ToolChatData {
  const args = { textPrefix: (key: string) => key === 'file_path' ? options.file : key === 'description' ? options.description : undefined }
  return { root: {
    kind: 'tool-result', callId: id, name, time, args, call: null, seq: time, callTime: time - (options.duration ?? 10),
    isError: !!options.bad, content: options.content ?? [], subCalls: [],
    meta: options.sources === undefined ? options.meta : { sources: Array.from({ length: options.sources }, () => ({})) },
  } as ToolResultNode }
}

test('an accepted model report is shown as public text without another tool summary', () => {
  const report = { stageProgress: { finding: '导出按钮在 320px 下溢出了。', next: '我接着读窄屏复验记录。' } }
  const good = result('one', PROGRESS_TOOL, 300, { meta: report })
  const rejected = result('two', PROGRESS_TOOL, 500, { meta: report, bad: true })
  expect(stageSummaries([good, rejected], [], true, null, text)).toEqual([
    { id: 'report:one', text: '导出按钮在 320px 下溢出了。 我接着读窄屏复验记录。' },
  ])
})

function assistant(step: number, time: number, value: string): AssistantChatData {
  return { status: 'settled', turn: 1, step, time, blocks: [
    { kind: 'reasoning', text: 'Fixture private reasoning' },
    { kind: 'text', text: value },
    { kind: 'tool-call', name: 'read', callId: 'read', argsRaw: '{}' },
  ] }
}

test('a long tool-only stretch keeps a few grouped results and leaves command titles to the tool rows', () => {
  const work = Array.from({ length: 24 }, (_, index) => result(`command:${index}`, 'bash', index * 9500, {
    description: `Detailed command title ${index}`, bad: index === 20,
  }))
  const summaries = stageSummaries(work, [], true, null, text)
  expect(summaries.length).toBeGreaterThanOrEqual(2)
  expect(summaries.length).toBeLessThanOrEqual(4)
  expect(summaries.map(note => note.text).join(' ')).not.toContain('Detailed command title')
  expect(summaries.at(-1)?.text).toContain('1 次工具操作未完成')
})

test('a milestone describes recorded search results and groups silent tool calls by their outcomes', () => {
  const search = result('search', 'web_search', 100, { sources: 5 })
  const first = result('one', 'read', 200, { file: '/tmp/example/README.md' })
  const second = result('two', 'read', 300, { file: '/tmp/example/Assistant.tsx' })
  const failure = result('three', 'read', 400, { bad: true, file: '/tmp/example/missing.md' })
  const command = result('command', 'bash', 500, { description: '核对设置' })
  expect(stageSummaries([search, first, second], [], false, null, text)).toEqual([
    { id: 'tool:search', afterCallId: 'two', text: '这一段读取文件 2 次。搜索返回了 5 条来源。' },
  ])
  expect(stageSummaries([search, first, second, failure, command], [], true, null, text).at(-1)).toEqual({
    id: 'tool:three', afterCallId: 'command', text: '这一段运行了 1 次命令。有 1 次工具操作未完成。',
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

test('public progress is preserved when a couple of routine results arrive just after it', () => {
  const note = assistant(2, 1000, '我先查看设置截图。')
  const content = [{ type: 'image', attachment: { attachmentId: 'opaque-fixture-id', mediaType: 'image/png',
    width: 1200, height: 800, bytes: 2048, name: '设置截图.png' } }] as ToolResultNode['content']
  const image = result('image', 'read_image', 1100, { content })
  const command = result('command', 'bash', 3900, { description: '对照截图和设置入口' })
  expect(stageSummaries([image, command], [note], false, null, text)).toEqual([
    { id: 'assistant:2', text: '我先查看设置截图。' },
  ])
  const failed = result('failed', 'read_image', 1100, { bad: true, content })
  expect(stageSummaries([failed], [], false, null, text)).toEqual([])
})

test('a single slow result remains available as activity without becoming a permanent summary', () => {
  const slow = result('slow', 'read', 9000, { file: '交付记录.md', duration: 5600 })
  expect(stageSummaries([slow], [], false, null, text)).toEqual([])
})

test('parallel results keep later summaries below the previous native tool anchor', () => {
  const tools = [
    result('slow-search', 'web_search', 21000, { sources: 2 }),
    result('slow-command', 'bash', 29000, { description: '核对设置' }),
    result('slow-edit', 'edit', 39000, { file: 'one.md' }),
    result('one', 'read', 100, { file: 'one.md' }),
    result('two', 'read', 200, { file: 'two.md' }),
    result('three', 'read', 300, { file: 'three.md' }),
  ]
  const stages = stageSummaries(tools, [], false, null, text)
  expect(stages.map(stage => stage.afterCallId)).toEqual(['three', 'three'])
})
