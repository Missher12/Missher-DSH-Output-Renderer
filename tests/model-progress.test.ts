import type { Context } from '@deepseek-ai/cordis'
import { expect, test, vi } from 'vitest'
import { apply, Config } from '../src/index.ts'
import { PROGRESS_TOOL } from '../src/progress-report.ts'

type Tool = { name: string; execute(args: unknown, execution: unknown): Promise<unknown> }
type EventListener = (session: object, event: unknown) => void

function host() {
  const sections = new Map<string, (context: unknown) => string>()
  const reminders = new Map<string, (context: unknown) => string>()
  const tools = new Map<string, { tool: Tool; when: (context: unknown) => boolean }>()
  const disposers: (() => void)[] = []
  let listener: EventListener | undefined
  const scope = {
    settings: { configure: () => () => {} },
    get: (name: string) => name === 'systemPrompt' ? {
      section: (value: { name: string; text: (context: unknown) => string }) => {
        sections.set(value.name, value.text)
        return () => { sections.delete(value.name) }
      },
      context: (value: { name: string; text: (context: unknown) => string }) => {
        reminders.set(value.name, value.text)
        return () => { reminders.delete(value.name) }
      },
    } : name === 'tools' ? {
      register: (tool: Tool, { when }: { when: (context: unknown) => boolean }) => {
        tools.set(tool.name, { tool, when })
        return () => { tools.delete(tool.name) }
      },
    } : undefined,
    effect: (effect: () => () => void) => { disposers.push(effect()) },
    on: (_name: string, callback: EventListener) => { listener = callback; return () => { listener = undefined } },
  }
  const context = { ...scope, inject: (_services: string[], install: (ctx: typeof scope) => void) => install(scope) }
  return { context: context as unknown as Context, sections, reminders, tools,
    emit: (session: object, event: unknown) => listener?.(session, event), dispose: () => disposers.forEach(dispose => dispose()) }
}

test('concise chat asks the main agent for public progress in its existing tool steps', () => {
  const { context, sections, dispose } = host()
  apply(context, Config({ layout: 'cards' }))
  const render = sections.get('missher-output-renderer-progress')!
  const section = render({ agent: { session: { header: {} } } })
  expect(section).toContain('visible assistant text')
  expect(section).toContain('alongside the next work tool in the same assistant response')
  expect(section).toContain('what you will do next')
  expect(render({ agent: { session: { header: { origin: 'subagent' } } } })).toBe('')
  expect(render({})).toBe('')
  const browser = sections.get('missher-output-renderer-browser')!
  expect(browser({ agent: { session: { header: {} } } })).toContain('read_image on that exact path')
  expect(browser({ agent: { session: { header: { origin: 'subagent' } } } })).toBe('')
  dispose()
  expect(sections.size).toBe(0)
})

test('an opening report is accepted and a long turn can publish more than three milestones', async () => {
  const { context, tools, reminders, emit } = host()
  apply(context, Config({ layout: 'cards' }))
  const entry = tools.get(PROGRESS_TOOL)!
  const session = { header: {} }
  const agent = { session }
  const reminder = reminders.get('missher-output-renderer-stage-progress')!
  const report = { message: '窄屏下按钮仍然可点。我会继续验证键盘焦点。' }
  const result = (id: string, isError = false) => emit(session, {
    type: 'tool/result', data: { turn: 1, message: { toolCallId: id, isError } },
  })
  const submit = (callId: string, args: unknown = report) =>
    entry.tool.execute(args, { agent, callId, signal: new AbortController().signal })
  expect(entry.when({ agent })).toBe(true)
  expect(entry.when({ agent: { session: { header: { origin: 'subagent' } } } })).toBe(false)
  expect(await submit('outside-turn')).not.toHaveProperty('message')
  emit(session, { type: 'turn/start', data: { turn: 1 } })
  expect(await submit('malformed', { message: '   ' })).not.toHaveProperty('message')
  expect(reminder({ agent })).toContain('first tool-using response')
  expect(await submit('opening', { finding: '我先核对首条记录。', next: '然后逐项查看截图。' })).toEqual({
    message: '我先核对首条记录。然后逐项查看截图。', receipt: expect.stringContaining('Progress delivered'),
  })
  result('opening')
  expect(await submit('duplicate')).not.toHaveProperty('message')
  for (let i = 0; i < 5; i++) {
    for (let work = 0; work < 3; work++) result(`work:${i}:${work}`)
    expect(reminder({ agent })).toContain('A progress checkpoint is available now.')
    expect(await submit(`report:${i}`)).toHaveProperty('message', report.message)
    result(`report:${i}`)
    expect(reminder({ agent })).toBe('')
  }
  emit(session, { type: 'turn/end', data: { turn: 1 } })
  expect(await submit('after-turn')).not.toHaveProperty('message')
})

test('a slow checkpoint can report after one result and duplicates or reports do not advance the count', async () => {
  vi.useFakeTimers()
  try {
    const { context, tools, reminders, emit } = host()
    apply(context, Config({ layout: 'cards' }))
    const session = { header: {} }
    const agent = { session }
    const reminder = reminders.get('missher-output-renderer-stage-progress')!
    const submit = (callId: string) => tools.get(PROGRESS_TOOL)!.tool.execute({ message: '我先核对资料。' },
      { agent, callId, signal: new AbortController().signal })
    emit(session, { type: 'turn/start', data: { turn: 1 } })
    expect(await submit('opening')).toHaveProperty('message')
    const result = (id: string, isError = false) => emit(session, {
      type: 'tool/result', data: { turn: 1, message: { toolCallId: id, isError } },
    })
    emit(session, { type: 'tool/call', data: { turn: 1, name: PROGRESS_TOOL, callId: 'skipped' } })
    result('opening')
    result('skipped')
    result('work')
    result('work')
    result('failed', true)
    expect(reminder({ agent })).toBe('')
    vi.advanceTimersByTime(20_000)
    expect(reminder({ agent })).toContain('A progress checkpoint')
    expect(await submit('next')).toHaveProperty('message')
  } finally {
    vi.useRealTimers()
  }
})

test('the prompt follows the live reply layout', () => {
  const { context, sections } = host()
  const reader = Config({ layout: 'reader' })
  const cards = Config({ layout: 'cards' })
  let layout = reader.layout
  apply(context, { ...reader, get layout() { return layout } })
  const render = sections.get('missher-output-renderer-progress')!
  const agent = { agent: { session: { header: {} } } }
  expect(render(agent)).toBe('')
  layout = cards.layout
  expect(render(agent)).toContain('public progress updates')
})
