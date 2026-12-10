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

test('historical session receipts use public labels and preserve unreadable records as generic details', () => {
  const t = (key: keyof typeof zh) => zh[key]
  const historic = (name: string, value: string) => result(name, name, 10, { content: [{ type: 'text', text: value }] }).root
  expect(toolDetailLabel(historic('session_list', '{"self":"private-id","sessions":[{"title":"private title"}],"truncated":false}'), t))
    .toBe('已查看会话状态')
  expect(toolDetailLabel(historic('session_read', '{"session_id":"private-id","turns":[{"text":"private reply"}],"total_turns":1,"truncated":false}'), t))
    .toBe('已读取会话')
  expect(toolDetailLabel(historic('session_send', '{"session_id":"private-id","delivered":true,"running":true}'), t))
    .toBe('已向会话发送消息')
  expect(toolDetailLabel(historic('session_send', '{"session_id":"private-id","delivered":false,"reason":"private diagnostic"}'), t))
    .toBe('未能发送会话消息')
  expect(toolDetailLabel(historic('session_send', '{"session_id":"private-id","delivered":true\n… (truncated)'), t))
    .toBe('调用工具 session_send')
  expect(toolDetailLabel(historic('session_send', '{"running":true}'), t)).toBe('调用工具 session_send')
  expect(toolDetailLabel(historic('another_tool', '{"session_id":"private-id","delivered":true}'), t))
    .toBe('调用工具 another_tool')
})

test('native wait statuses preserve chronology inside the same mixed activity group', () => {
  const t = (key: keyof typeof zh) => zh[key]
  const stamp = (id: string, op: string, status: string, time: number) =>
    result(id, `session_${op}`, time, { meta: { sessionBridge: { v: 1, op, status } } })
  const open = assistant(1, 5, '我会把这项检查交给另一个会话。')
  const next = assistant(2, 70, '我继续核对读回的结果。')
  const later = result('later', 'read', 80)
  const calls = [result('command', 'bash', 10), stamp('send', 'send', 'accepted', 20),
    stamp('timeout', 'wait', 'timeout', 30), stamp('input', 'wait', 'input-required', 40),
    stamp('idle', 'wait', 'idle', 50), stamp('read', 'read', 'read', 60)]
  const timeline = projectTimeline([later, ...calls.toReversed()], [open, next], [], [], null, false)
  expect(timeline.entries).toMatchObject([
    { kind: 'note' }, { kind: 'group', calls: calls.map(call => call.root) }, { kind: 'note' }, { kind: 'group', calls: [later.root] },
  ])
  const group = timeline.entries[1]!
  if (group.kind !== 'group') throw new Error('Expected one mixed tool group')
  expect(activityGroupLabel(group.calls, t)).toBe('运行了命令，跨会话协作')
  expect(group.calls.map(call => toolDetailLabel(call, t))).toEqual([
    '运行命令', '已向会话发送消息', '已等待会话 · 等待超时', '已等待会话 · 需要输入', '已等待会话 · 已空闲', '已读取会话',
  ])
  for (const meta of [
    { sessionBridge: { v: 2, op: 'wait', status: 'idle' } },
    { sessionBridge: { v: 1, op: 'send', status: 'idle' } },
    { sessionBridge: { v: 1, op: 'wait', status: 'completed' } },
  ]) {
    expect(toolDetailLabel(result('bad', 'session_wait', 80, { meta }).root, t)).toBe('调用工具 session_wait')
  }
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
