// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { render, fireEvent, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ImageActivity } from '../src/client/ReadImage.tsx'
import { ReportedProgress } from '../src/client/ReportedProgress.tsx'
import { TurnStageSummaries } from '../src/client/TurnStageSummaries.tsx'
import { zh } from '../src/client/locales.ts'

const { markdown } = vi.hoisted(() => ({ markdown: vi.fn() }))
vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({
  MarkdownText: (props: { variant: string; text: string }) => {
    markdown(props)
    return <div data-markdown-variant={props.variant}>{props.text}</div>
  },
}))
afterEach(() => markdown.mockClear())
const t = (key: keyof typeof zh) => zh[key]

test('the live browser card becomes the same compact card when the surrounding process closes', () => {
  const preview = { attachmentId: 'browser-preview', mediaType: 'image/png' as const, width: 960, height: 540, bytes: 2048 }
  const viewer = vi.fn()
  const browser = { kind: 'browser' as const, id: 'browser:open', callId: 'open', state: 'running' as const, action: '查看检测结果', preview }
  const note = { kind: 'note' as const, id: 'note', text: '我来核对页面。' }
  const props = { text: t, renderImage: () => <div />, renderResponse: () => null,
    renderBrowserPreview: (image: typeof preview) => <button onClick={() => viewer(image)}>查看浏览器截图</button> }
  const view = render(<TurnStageSummaries {...props} closed={false} timeline={{ entries: [note, browser], system: [] }} />)
  const card = view.container.querySelector('article')
  const thumbnail = view.getByRole('button', { name: '查看浏览器截图' })
  expect(card?.getAttribute('data-output-browser-state')).toBe('running')
  expect(view.getByText('正在使用 Ego Browser')).toBeTruthy()
  thumbnail.focus()
  view.rerender(<TurnStageSummaries {...props} closed mediaOnly
    timeline={{ entries: [note, { ...browser, state: 'finished', action: '已核对检测结果' }], system: [] }} />)
  expect(view.container.querySelector('article')).toBe(card)
  expect(card?.getAttribute('data-output-browser-state')).toBe('finished')
  expect(view.getByText('已核对检测结果')).toBeTruthy()
  expect(view.queryByText('我来核对页面。')).toBeNull()
  expect(document.activeElement).toBe(thumbnail)
  fireEvent.click(thumbnail)
  expect(viewer).toHaveBeenCalledWith(preview)
})

test('a valid image is expanded on arrival and the filename is only a tooltip', () => {
  const attachment = { attachmentId: 'case-image', mediaType: 'image/png', width: 100, height: 70, bytes: 1024, name: 'preview.png' }
  const openViewer = vi.fn()
  const gallery = vi.fn(() => <button onClick={openViewer}><img src="/preview.png" alt="查看图像" /></button>)
  const loadImage = vi.fn(async () => 'blob:actual-host-image')
  const props = { callId: 'read-1', toolName: 'read_image', t, loadImage, renderFactorySlot: gallery }
  const view = render(<ImageActivity {...props} phase="start" block={{ argsRaw: '{"file_path":"preview.png"}' }} />)
  expect(view.queryByRole('img')).toBeNull()
  view.rerender(<ImageActivity {...props} phase="result" block={{ content: [{ type: 'image', attachment }] }} />)
  const caption = view.getByRole('button', { name: '已查看 1 张图像' })
  expect(caption.getAttribute('aria-expanded')).toBe('true')
  expect(caption.getAttribute('title')).toBe('preview.png')
  expect(caption.textContent).not.toContain('preview.png')
  const sheet = document.createElement('style')
  sheet.textContent = readFileSync('src/client/styles.css', 'utf8')
  document.head.append(sheet)
  try {
    const heading = getComputedStyle(caption)
    const body = getComputedStyle(view.container.querySelector('.dsh-output-image-body')!)
    expect([heading.display, heading.alignItems, heading.minBlockSize, heading.lineHeight]).toEqual(['flex', 'center', '20px', '1.45'])
    expect([body.marginTop, body.marginBottom, body.paddingBottom]).toEqual(['6px', '0px', '3px'])
  } finally {
    sheet.remove()
  }
  expect(gallery).toHaveBeenLastCalledWith('conversation.images.content',
    { images: [{ attachment }], loadImage, align: 'start' }, expect.anything())
  fireEvent.click(view.getByRole('img'))
  expect(openViewer).toHaveBeenCalledOnce()
  fireEvent.click(caption)
  expect(caption.getAttribute('aria-expanded')).toBe('false')
  expect(view.queryByRole('img')).toBeNull()
  expect(view.queryByText('打开源文件')).toBeNull()
  expect(view.queryByText('工具详情')).toBeNull()
})

test('a viewed image keeps its native thumbnail button in the compact timeline row', () => {
  const attachment = { attachmentId: 'viewed-image', mediaType: 'image/png', width: 640, height: 360, bytes: 1024 }
  const clickPreview = vi.fn()
  const props = { callId: 'read-compact', toolName: 'read_image', phase: 'result' as const, t,
    block: { content: [{ type: 'image', attachment }] },
    loadImage: vi.fn(async () => 'blob:image'),
    renderFactorySlot: () => <button onClick={clickPreview}><img src="/image.png" alt="查看原图" /></button>,
  }
  const view = render(<ImageActivity {...props} cardMode="expanded" />)
  const thumbnail = view.getByRole('button', { name: '查看原图' })
  expect(thumbnail.closest('[data-output-compact-preview]')).toBeNull()
  view.rerender(<ImageActivity {...props} cardMode="compact" />)
  expect(thumbnail.closest('[data-output-compact-preview]')).not.toBeNull()
  expect(view.getByRole('button', { name: '查看原图' })).toBe(thumbnail)
  expect(view.container.querySelector('.dsh-output-image-caption')?.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(thumbnail)
  expect(clickPreview).toHaveBeenCalledOnce()
})

test('a folded image card keeps its caption centered by clipping the preview spacing', () => {
  const attachment = { attachmentId: 'caption-image', mediaType: 'image/png', width: 640, height: 360, bytes: 1024 }
  const view = render(<>
    <style>{readFileSync('src/client/styles.css', 'utf8')}</style>
    <ImageActivity callId="caption-image" toolName="read_image" phase="result" cardMode="expanded" t={t}
      block={{ content: [{ type: 'image', attachment }] }}
      loadImage={async () => 'blob:image'}
      renderFactorySlot={() => <button><img src="/image.png" alt="原图" /></button>} />
  </>)
  const caption = within(view.container).getByRole('button', { name: '已查看 1 张图像' })
  const card = caption.closest('[data-output-media-card]')!
  const body = document.getElementById(caption.getAttribute('aria-controls')!)!
  fireEvent.click(caption)
  expect(caption.getAttribute('aria-expanded')).toBe('false')
  expect(body.getAttribute('aria-hidden')).toBe('true')
  expect(getComputedStyle(card).rowGap).toBe('0px')
  expect(getComputedStyle(body.querySelector('.dsh-output-image-body')!).paddingBlockStart).toBe('8px')
})

test('expanded previews and compact tiles fit the native image inside one bounded row', () => {
  const view = render(<>
    <style>{readFileSync('src/client/styles.css', 'utf8')}</style>
    <div data-output-media-preview>
      <button data-variant="single" aria-label="大预览"><img alt="" /></button>
    </div>
    <div data-output-media-preview data-output-compact-preview>
      <button data-variant="tile" aria-label="小缩略图"><img alt="" /></button>
    </div>
    <button data-variant="single" aria-label="原生图片"><img alt="" /></button>
  </>)
  for (const name of ['大预览', '小缩略图']) {
    const frame = view.getByRole('button', { name })
    expect(getComputedStyle(frame).gridTemplateRows).toBe('minmax(0, 1fr)')
    const image = getComputedStyle(frame.querySelector('img')!)
    expect(image.objectFit).toBe('contain')
    expect(image.objectPosition).toBe('center')
  }
  const native = view.getByRole('button', { name: '原生图片' })
  expect(getComputedStyle(native).gridTemplateRows).toBe('none')
})

test('reports pass Markdown syntax and the recorded finding + next format to the compact host renderer', () => {
  const props = { callId: 'report-1', toolName: 'report_stage_progress', phase: 'result' as const, outputText: t,
    useDisclosure: () => { throw Error('Progress needs no native tool disclosure') } }
  const view = render(<ReportedProgress {...props} block={{ meta: { stageProgress: { message: '已核对 **窄屏** 和 `README.md`。接着复验。' } } }} />)
  expect(markdown).toHaveBeenLastCalledWith(expect.objectContaining({
    text: '已核对 **窄屏** 和 `README.md`。接着复验。', variant: 'compact', streaming: false,
  }))
  view.rerender(<ReportedProgress {...props} block={{ meta: { stageProgress: { finding: '改好了 **窄屏**。', next: '现在复验。' } } }} />)
  expect(view.container.querySelector('[data-markdown-variant="compact"]')?.textContent).toBe('改好了 **窄屏**。现在复验。')
})
