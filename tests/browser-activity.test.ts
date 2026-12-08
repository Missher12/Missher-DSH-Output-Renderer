import { expect, test } from 'vitest'
import type { ToolCallBlock, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { zh } from '../src/client/locales.ts'
import { activeTimelineTitle, projectTimeline } from '../src/client/stage-summary.ts'

const screenshot = '/tmp/ego-browser-shot.png'
const latest = '/tmp/ego-browser-latest.png'
const image = { attachmentId: 'first', mediaType: 'image/png', width: 1200, height: 800, bytes: 2400 }
const newerImage = { ...image, attachmentId: 'second' }
const t = (key: keyof typeof zh) => zh[key]

function call(id: string, time: number, name: string, values: Record<string, string>,
  content?: ToolResultNode['content']): ToolChatData {
  const common = {
    callId: id, time, name, args: { textPrefix: (key: string) => values[key] },
  }
  return { root: (content
    ? { ...common, kind: 'tool-result', seq: time, callTime: time, content, isError: false }
    : { ...common, phase: 'start' }) as ToolCallBlock }
}

function browser(id: string, time: number, description: string, output?: string) {
  return call(id, time, 'bash', { command: 'ego-browser nodejs <<\'EOF\'\n/* browser action */\nEOF', description },
    output === undefined ? undefined : [{ type: 'text', text: output }])
}

function read(id: string, time: number, file_path: string, attachment = image) {
  return call(id, time, 'read_image', { file_path }, [{ type: 'image', attachment }] as ToolResultNode['content'])
}

const timeline = (tools: ToolChatData[], live = true) => projectTimeline(tools, [], [], [], null, live)

test('one card tracks the current Ego Browser action and the latest committed screenshot', () => {
  const started = timeline([browser('open', 10, '打开报告')])
  const first = browser('open', 10, '打开报告', '[stderr]\nOpened the page\nDSH_BROWSER {"preview":"/tmp/ego-browser-shot.png"}\n')
  const initialImage = read('read', 20, screenshot)
  const active = timeline([first, initialImage, browser('click', 30, '查看运行日志')])
  expect(started.entries).toMatchObject([{ kind: 'browser', action: '打开报告', state: 'running' }])
  expect(active.entries).toMatchObject([
    { kind: 'browser', id: started.entries[0]!.id, action: '查看运行日志', preview: image, state: 'running' },
  ])
  expect(activeTimelineTitle(active, undefined, t)).toBeUndefined()

  const clicked = browser('click', 30, '查看运行日志', 'DSH_BROWSER {"preview":"/tmp/ego-browser-latest.png"}')
  const finish = browser('finish', 60, '关闭标签页', '[stderr]\nDSH_BROWSER {"finished":true,"summary":"已核对运行日志"}')
  const work = [first, initialImage, clicked, read('next', 40, latest, newerImage), finish]
  expect(timeline(work).entries).toMatchObject([
    { kind: 'browser', id: started.entries[0]!.id, action: '已核对运行日志', preview: newerImage, state: 'finished' },
  ])
  expect(timeline(work, false)).toEqual(timeline(work))
})

test('only real Ego Browser commands and their explicitly linked image attachment belong in the card', () => {
  const imitation = call('regular', 5, 'bash', { command: 'echo ego-browser nodejs' },
    [{ type: 'text', text: 'DSH_BROWSER {"preview":"/tmp/ego-browser-shot.png"}' }])
  const tools = [imitation, read('before', 7, screenshot), browser('start', 10, '检查页面', 'No screenshot result'),
    read('unrelated', 20, screenshot), browser('failure', 30, '继续检查', '[exit code: 1]')]
  expect(timeline(tools).entries).toMatchObject([
    { kind: 'group' }, { kind: 'image' }, { kind: 'browser', state: 'failed' }, { kind: 'image' },
  ])
  expect(timeline(tools).entries[2]).not.toHaveProperty('preview')
})

test('turn closure settles the unfinished browser card without fabricating a screenshot', () => {
  const tools = [browser('open', 10, '打开报告', 'DSH_BROWSER {"preview":"/tmp/ego-browser-shot.png"}')]
  expect(timeline(tools, false).entries).toMatchObject([{ kind: 'browser', state: 'finished' }])
  expect(timeline(tools, false).entries[0]).not.toHaveProperty('preview')
})

test('standard Ego Browser output previews screenshots without a special receipt and survives a retry', () => {
  const command = 'ego-browser nodejs <<\'EOF\'\nconst shot = await page.screenshot()\nconsole.log({ screenshot: shot })\nEOF'
  const open = call('open', 10, 'bash', { command, description: '打开 MDN' },
    [{ type: 'text', text: "[stderr]\n{ page: 'p1', shot: '/tmp/ego-browser-shot.png' }" }])
  const failure = browser('attempt', 30, '查看章节', '[exit code: 1]')
  const retry = browser('retry', 40, '重新定位章节')
  const current = [open, read('image', 20, screenshot), failure, retry]
  expect(timeline(current).entries).toMatchObject([
    { kind: 'browser', id: 'browser:open', action: '重新定位章节', state: 'running', preview: image },
  ])
  const finish = call('finish', 50, 'bash',
    { command: 'ego-browser nodejs <<\'EOF\'\nawait task.finish({ keep: [] });\nEOF', description: '关闭任务' }, [])
  expect(timeline([...current.slice(0, -1), browser('retry', 40, '重新定位章节', '找到章节'), finish]).entries)
    .toMatchObject([{ kind: 'browser', id: 'browser:open', action: '重新定位章节', state: 'finished', preview: image }])
})
