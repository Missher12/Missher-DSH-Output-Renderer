import type { Context } from '@deepseek-ai/cordis'
import { expect, test } from 'vitest'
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
  dispose()
  expect(sections.size).toBe(0)
})

test('the progress tool stays available but only publishes at checkpoints with a per-turn cap', async () => {
  const { context, tools, reminders, emit } = host()
  apply(context, Config({ layout: 'cards' }))
  const entry = tools.get(PROGRESS_TOOL)!
  const session = { header: {} }
  const agent = { session }
  const reminder = reminders.get('missher-output-renderer-stage-progress')!
  const toolResult = (turn: number, callId: string) => emit(session, { type: 'tool/result', data: { turn, message: { toolCallId: callId } } })
  const report = { finding: '窄屏下按钮仍然可点。', next: '我会继续验证键盘焦点。' }
  const addResults = (turn: number) => { for (let n = 0; n < 3; n++) toolResult(turn, `work:${n}`) }
  const submit = (callId: string) => entry.tool.execute(report, { agent, callId, signal: new AbortController().signal })
  expect(entry.when({ agent })).toBe(true)
  expect(entry.when({ agent: { session: { header: { origin: 'subagent' } } } })).toBe(false)
  expect(reminder({ agent })).toBe('')
  expect(await submit('early')).toEqual({ receipt: expect.stringContaining('Wait for another checkpoint') })
  for (let note = 0; note < 3; note++) {
    addResults(1)
    expect(entry.when({ agent })).toBe(true)
    expect(reminder({ agent })).toContain('A progress checkpoint is available now.')
    expect(await submit(`report:${note}`)).toEqual({ ...report, receipt: expect.stringContaining('Progress delivered') })
    toolResult(1, `report:${note}`)
    expect(entry.when({ agent })).toBe(true)
    expect(reminder({ agent })).toBe('')
  }
  addResults(1)
  expect(await submit('extra')).toEqual({ receipt: expect.stringContaining('Wait for another checkpoint') })
  emit(session, { type: 'turn/end', data: { turn: 1 } })
  addResults(2)
  expect(reminder({ agent })).toContain('A progress checkpoint is available now.')
})

test('an early rejected report does not count as a work result', () => {
  const { context, reminders, emit } = host()
  apply(context, Config({ layout: 'cards' }))
  const session = { header: {} }
  for (const callId of ['read:1', 'read:2']) emit(session, { type: 'tool/result', data: { turn: 1, message: { toolCallId: callId } } })
  emit(session, { type: 'tool/call', data: { turn: 1, name: PROGRESS_TOOL, callId: 'early' } })
  emit(session, { type: 'tool/result', data: { turn: 1, message: { toolCallId: 'early' } } })
  expect(reminders.get('missher-output-renderer-stage-progress')!({ agent: { session } })).toBe('')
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
