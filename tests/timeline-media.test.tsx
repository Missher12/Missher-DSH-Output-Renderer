// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { render, fireEvent } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ImageActivity } from '../src/client/ReadImage.tsx'
import { ReportedProgress } from '../src/client/ReportedProgress.tsx'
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
