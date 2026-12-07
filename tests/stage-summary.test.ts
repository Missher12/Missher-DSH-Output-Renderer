import { expect, test } from 'vitest'
import type { AssistantChatData, ChatNode, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { activityGroupLabel, projectTimeline, publicProgress, toolDetailLabel } from '../src/client/stage-summary.ts'
import { PROGRESS_TOOL } from '../src/progress-report.ts'
import { zh } from '../src/client/locales.ts'

function result(id: string, name: string, time: number, options: Partial<ToolResultNode> = {}): ToolChatData {
  return { root: {
    kind: 'tool-result', callId: id, name, time, args: { textPrefix: () => undefined }, call: null, seq: time, callTime: time - 1,
    isError: false, content: [], subCalls: [], ...options,
  } as ToolResultNode }
}

function assistant(step: number, time: number, text: string): AssistantChatData {
  return { status: 'settled', turn: 1, step, time, blocks: [
    { kind: 'reasoning', text: 'Raw reasoning' },
    { kind: 'text', text },
    { kind: 'tool-call', name: 'read', callId: 'read', argsRaw: '{}' },
  ] }
}

test('PowerShell details show a compact command or fall back to its description', () => {
  const script = '  Write-Output "first"\r\n\tWrite-Output "second"  '
  const label = (values: Record<string, string>) => toolDetailLabel(result('powershell', 'pwsh', 10, {
    args: { value: (key: string) => values[key], textPrefix: (key: string) => values[key] } as ToolResultNode['args'],
  }).root, key => zh[key])
  expect(label({ command: script, description: '读取结果' })).toBe('Write-Output "first" Write-Output "second"')
  expect(label({ description: '  读取\n  结果  ' })).toBe('读取 结果')
})

test('contiguous tools group across context and reasoning, with the same sequence when replayed', () => {
  const file = result('file-a', 'read', 10)
  const next = result('file-b', 'read', 30)
  const command = result('command', 'bash', 40)
  const image = result('image', 'read_image', 60)
  const search = result('search', 'web_search', 70)
  const failed = result('failed', 'bash', 80, { isError: true })
  const ask = result('ask', 'ask_user_question', 90)
  const system = { kind: 'context', seq: 20, time: 20, producer: { name: 'skill-catalog' },
    content: [{ type: 'text', text: 'Hidden context' }] } as ChatNode<'context'>['data']
  const work = [file, next, command, image, search, failed, ask]
  const assistants = [assistant(1, 5, ''), assistant(2, 50, '发现了一个问题。')]
  const live = projectTimeline(work, assistants, [system], [], null, true)
  const replay = projectTimeline(work, assistants, [system], [], null, false)
  expect(live).toEqual(replay)
  expect(live.entries.map(entry => entry.kind)).toEqual(['group', 'note', 'image', 'group', 'error'])
  const first = live.entries[0]!
  expect(first).toMatchObject({ id: 'group:start', calls: [file.root, next.root, command.root] })
  if (first.kind !== 'group') throw Error('Expected a collapsed activity group')
  expect(activityGroupLabel(first.calls, key => zh[key])).toBe('已读取 2 个文件，运行了命令')
  expect(live.system.map(entry => entry.label)).toEqual(['thinking', 'context', 'thinking'])
})

test('a completed report is a public paragraph and a skipped report does not split an activity group', () => {
  const report = { stageProgress: { finding: '窄屏按钮完整。', next: '接着检查焦点。' } }
  const rejected = result('skipped', PROGRESS_TOOL, 50, { meta: report, isError: true })
  const projected = projectTimeline([result('opening', PROGRESS_TOOL, 10, { meta: report }),
    result('file', 'read', 40), rejected, result('command', 'bash', 60)], [], [], [], null, true)
  expect(projected.entries).toMatchObject([
    { kind: 'note', text: '窄屏按钮完整。接着检查焦点。' }, { kind: 'group', calls: [{ name: 'read' }, { name: 'bash' }] },
  ])
})

test('resequencing parallel tools during dispatch keeps the original group identity', () => {
  const opening = assistant(1, 5, '先读取并核对。')
  const file = result('file', 'read', 30)
  const command = result('command', 'bash', 40)
  const started = projectTimeline([file, command], [opening], [], [], null, true)
  const resequenced = projectTimeline([result('file', 'read', 50), command], [opening], [], [], null, true)
  expect(resequenced.entries[1]).toMatchObject({ id: started.entries[1]!.id, calls: [command.root, expect.anything()] })
})

test('public progress retains long Markdown and the closing reply stays outside the recorded work', () => {
  const note = '已经找到 **入口**。打开[报告](https://example.com)核对 `README.md`。\n\n' + '继续验证。'.repeat(100)
  const step = assistant(1, 10, note)
  expect(publicProgress(step)).toBe(note)
  expect(projectTimeline([], [step, assistant(2, 20, '最终答复')], [], [], 2, false).entries)
    .toEqual([{ kind: 'note', id: 'step:1', text: note, running: false }])
})
