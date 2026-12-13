import { expect, test } from 'vitest'
import type { ToolCallBlock, ToolChatData, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { zh } from '../src/client/locales.ts'
import { activeTimelineTitle, projectTimeline } from '../src/client/stage-summary.ts'
import { readBrowserReceipt } from '../src/client/browser-receipt.ts'
import { readImageAttachments } from '../src/client/read-image.ts'

test('receipt scanning is anchored to complete bounded lines and selects the latest valid preview', () => {
  for (const lineBreak of ['\n', '\r\n']) {
    for (const tail of ['', lineBreak]) {
      for (const pad of [0, 3910, 4500]) {
        const first = 'DSH_BROWSER {"preview":"/tmp/first.png"}'
        const last = 'DSH_BROWSER ' + ' '.repeat(pad) + '{"preview":"/tmp/last.png"}'
        const output = [first, 'prefix DSH_BROWSER {"preview":"/tmp/imitation.png"}',
          'DSH_BROWSER {"preview":"./relative.png"}', 'DSH_BROWSER {', last].join(lineBreak) + tail
        expect(readBrowserReceipt(output, 'ego-browser nodejs')).toEqual({
          preview: last.length > 4096 ? '/tmp/first.png' : '/tmp/last.png',
        })
      }
    }
  }
})

test('preview attachments require committed images and a non-failed call in every combination', () => {
  const valid = { attachmentId: 'ok', mediaType: 'image/png', width: 10, height: 10, bytes: 80 }
  for (const type of ['image', 'text', undefined]) {
    for (const attachment of [valid, { ...valid, width: 0 }, { ...valid, bytes: -1 },
      { ...valid, mediaType: 'text/plain' }, { ...valid, attachmentId: '' }, null]) {
      for (const isError of [false, true]) for (const interrupted of [false, true]) for (const stopped of [false, true]) {
        const parts = [{ type, attachment }, { type: 'text', attachment: valid }]
        const result = { isError, error: interrupted ? { code: 'interrupted' } : undefined, meta: { stopped },
          content: parts }
        const allowed = !isError && !interrupted && !stopped && type === 'image' && attachment === valid
        expect(readImageAttachments(result)).toEqual(allowed ? [valid] : [])
      }
    }
  }
})

const screenshot = '/tmp/ego-browser-shot.png'
const latest = '/tmp/ego-browser-latest.png'
const image = { attachmentId: 'first', mediaType: 'image/png', width: 1200, height: 800, bytes: 2400 }
const newerImage = { ...image, attachmentId: 'second' }
const t = (key: keyof typeof zh) => zh[key]

function call(id: string, time: number, name: string, values: Record<string, string>,
  content?: ToolResultNode['content']): ToolChatData {
  const common = {
    callId: id, time, name, args: {
      text: (key: string) => values[key],
      textPrefix: (key: string, limit: number) => values[key]?.slice(0, limit),
      value: () => undefined, // DSH's value() is for non-string arguments.
    },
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

test('a batch that saves named screenshots with no printed paths keeps its latest committed frame', () => {
  const command = [
    "ego-browser nodejs <<'EOF'", 'const shots = "/tmp/browser review/";',
    'const content = ' + JSON.stringify('content'.repeat(170)) + ';',
    'await page.screenshot({ path: shots + "overview.png" });',
    'await page.screenshot({', '  path: shots + "detail.png", fullPage: true', '});',
    'console.log({ approved: 2 });', 'EOF',
  ].join('\n')
  const open = call('open', 10, 'bash', { command, description: '核对响应式页面' },
    [{ type: 'text', text: '[stderr]\n{ approved: 2 }' }])
  const earlier = read('earlier', 30, '/tmp/browser review/overview.png')
  const absolute = read('latest', 20, 'detail.png', newerImage)
  const withCanonicalPath = { root: { ...absolute.root, meta: { path: '/tmp/browser review/detail.png' } } as ToolResultNode }
  const similar = read('unrelated', 40, '/tmp/unrelated/detail.png')
  const recentAction = browser('next', 50, '切换深色主题')
  expect(timeline([open, withCanonicalPath, earlier, similar, recentAction]).entries).toMatchObject([
    { kind: 'browser', state: 'running', action: '切换深色主题', preview: newerImage },
    { kind: 'image', call: { callId: 'unrelated' } },
  ])
  expect(timeline([open, withCanonicalPath, earlier, similar], false).entries[0])
    .toMatchObject({ kind: 'browser', state: 'finished', preview: newerImage })
})

test('a commented screenshot or ordinary script output cannot absorb a separate image', () => {
  const command = [
    "ego-browser nodejs <<'EOF'", '/*',
    'await page.screenshot({ path: "/tmp/never-taken.png" });', '*/',
    "console.log('still browsing');", 'EOF',
  ].join('\n')
  const browsing = call('browse', 10, 'bash', { command }, [{ type: 'text', text: 'still browsing' }])
  const unrelated = read('image', 20, '/tmp/never-taken.png')
  expect(timeline([browsing, unrelated]).entries).toMatchObject([
    { kind: 'browser' }, { kind: 'image', call: { callId: 'image' } },
  ])
  expect(timeline([browsing, unrelated]).entries[0]).not.toHaveProperty('preview')
})
