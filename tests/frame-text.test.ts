import { describe, expect, test, vi } from 'vitest'
import { FrameText, type FrameClock } from '../src/client/frame-text.ts'

class Clock implements FrameClock {
  time = 0
  seq = 0
  callbacks = new Map<number, (time: number) => void>()
  requests = 0
  request(callback: (time: number) => void) { this.requests++; this.callbacks.set(++this.seq, callback); return this.seq }
  cancel(id: number) { this.callbacks.delete(id) }
  advance(ms: number) {
    this.time += ms
    const pending = [...this.callbacks.values()]
    this.callbacks.clear()
    pending.forEach(callback => callback(this.time))
  }
}
function fixture(initial = '') {
  const clock = new Clock()
  const output: string[] = []
  const stream = new FrameText(initial, clock, text => output.push(text))
  return { clock, output, stream }
}
describe('display frame scheduling', () => {
  test.each([
    { name: 'settled', running: false, motion: 'smooth' as const, reduced: false },
    { name: 'fade', running: true, motion: 'fade' as const, reduced: false },
    { name: 'reduced motion', running: true, motion: 'smooth' as const, reduced: true },
  ])('$name displays long text without building unused grapheme boundaries', ({ running, motion, reduced }) => {
    const segment = vi.spyOn(Intl.Segmenter.prototype, 'segment')
    try {
      const initial = '历史文字。'.repeat(10_000)
      const { stream, clock, output } = fixture(initial)
      stream.update(initial, running, motion, reduced)
      stream.update(initial + '追加正文👩🏽‍💻', running, motion, reduced)
      clock.advance(16)
      expect(output.at(-1)).toBe(initial + '追加正文👩🏽‍💻')
      expect(segment.mock.calls.length).toBe(0)
      expect(clock.callbacks.size).toBe(0)
      stream.dispose()
    } finally {
      segment.mockRestore()
    }
  })

  test('switching from fade to smooth preserves newly extended graphemes', () => {
    const { stream, clock, output } = fixture()
    stream.update('A', true, 'fade')
    clock.advance(16)
    expect(output.at(-1)).toBe('A')
    stream.update('A👩', true, 'smooth')
    clock.advance(16)
    expect(output.at(-1)).toBe('A')
    const text = 'A👩🏽‍💻é终'
    stream.update(text, true, 'smooth')
    for (let i = 0; i < 30; i++) clock.advance(1000 / 240)
    expect(output.at(-1)).toBe('A👩🏽‍💻é')
    stream.update(text, false, 'smooth')
    expect(output.at(-1)).toBe(text)
    expect(clock.callbacks.size).toBe(0)
  })

  test('smooth resumes after a fade flush without losing text or replaying stale boundaries', () => {
    const { stream, clock, output } = fixture()
    const first = '起始👩🏽‍💻'
    stream.update(first, true, 'smooth')
    clock.advance(16)
    stream.update(first, true, 'fade')
    clock.advance(16)
    expect(output.at(-1)).toBe(first)
    const text = first + '续é👨‍👩‍👧‍👦终'
    stream.update(text, true, 'smooth')
    for (let i = 0; i < 30; i++) clock.advance(1000 / 240)
    expect(output.at(-1)).toBe(text.slice(0, -1))
    expect(output.every(value => text.startsWith(value))).toBe(true)
    stream.update(text, false, 'smooth')
    expect(output.at(-1)).toBe(text)
    expect(clock.callbacks.size).toBe(0)
  })

  for (const hz of [60, 120, 240]) test(`smooth output follows ${hz} Hz and drains within a short frame budget`, () => {
    const { stream, clock, output } = fixture()
    const text = '按显示帧更新。'.repeat(180)
    stream.update(text, true, 'smooth')
    for (let i = 0; i < Math.ceil(hz * .12); i++) clock.advance(1000 / hz)
    expect(output.length).toBeGreaterThanOrEqual(Math.floor(hz * .05))
    expect(output.at(-1)).toBe(text.slice(0, -1))
    expect(clock.callbacks.size).toBe(0)
    expect(output.every((value, i) => text.startsWith(value) && (i === 0 || value.startsWith(output[i - 1]!)))).toBe(true)
    stream.update(text, false, 'smooth')
    expect(output.at(-1)).toBe(text)
  })
  test('incoming burst renders once per display frame in fade mode', () => {
    const { stream, clock, output } = fixture()
    for (let i = 1; i <= 100; i++) stream.update('x'.repeat(i), true, 'fade')
    expect(clock.requests).toBe(1)
    expect(output).toEqual([])
    clock.advance(4.16)
    expect(output).toEqual(['x'.repeat(100)])
    expect(clock.callbacks.size).toBe(0)
  })
  test('settlement and cancellation publish the exact remaining source immediately', () => {
    const { stream, clock, output } = fixture()
    stream.update('完整 Markdown：**中文** 👩🏽‍💻', true, 'smooth')
    clock.advance(4)
    stream.update('完整 Markdown：**中文** 👩🏽‍💻', false, 'smooth')
    expect(output.at(-1)).toBe('完整 Markdown：**中文** 👩🏽‍💻')
    expect(clock.callbacks.size).toBe(0)
  })
  test('combining marks and ZWJ extensions are held at a grapheme boundary', () => {
    const { stream, clock, output } = fixture()
    for (const chunk of ['A👩', 'A👩🏽', 'A👩🏽‍', 'A👩🏽‍💻', 'A👩🏽‍💻e', 'A👩🏽‍💻é', 'A👩🏽‍💻é终']) {
      stream.update(chunk, true, 'smooth')
      for (let i = 0; i < 26; i++) clock.advance(1000 / 240)
    }
    expect(output.every(text => ['A', 'A👩🏽‍💻', 'A👩🏽‍💻é'].includes(text))).toBe(true)
    stream.update('A👩🏽‍💻é终', false, 'smooth')
    expect(output.at(-1)).toBe('A👩🏽‍💻é终')
  })
  test('replacing or shortening a source cannot replay the old reply', () => {
    const { stream, clock, output } = fixture('旧会话文字')
    stream.update('新的回复', true, 'smooth')
    expect(output).toEqual(['新的回复'])
    clock.advance(100)
    expect(output).toEqual(['新的回复'])
  })
  test('reduced motion and hidden-page flush schedule no background animation', () => {
    const { stream, clock, output } = fixture()
    stream.update('尊重减少动态效果', true, 'smooth', true)
    expect(clock.requests).toBe(0)
    stream.update('尊重减少动态效果，后台显示全文', true, 'smooth')
    stream.flush()
    expect(clock.callbacks.size).toBe(0)
    expect(output.at(-1)).toBe('尊重减少动态效果，后台显示全文')
  })
  test('dispose cancels pending callbacks and rejects subsequent updates', () => {
    const { stream, clock, output } = fixture()
    stream.update('旧会话', true, 'smooth')
    stream.dispose()
    stream.update('不再渲染', false, 'fade')
    clock.advance(100)
    expect(output).toEqual([])
    expect(clock.callbacks.size).toBe(0)
  })
})


test('a smooth stream never publishes a prefix inside a grapheme when chunks split UTF-16', () => {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  for (const text of ['🇨🇳 🇦🇺', 'A👩🏽‍💻🇨🇳Z', '文字é\r\n끝', '👍🏽👍🏿', 'x\u{E0100}y']) {
    const boundaries = new Set([...segmenter.segment(text)].map(part => part.index + part.segment.length))
    for (let stride = 1; stride <= text.length; stride++) {
      const { clock, output, stream } = fixture()
      for (let end = stride; end < text.length + stride; end += stride) {
        stream.update(text.slice(0, end), true, 'smooth')
        for (let frame = 0; frame < 9; frame++) clock.advance(16.67)
        expect(clock.callbacks.size, JSON.stringify({ text, stride, end })).toBe(0)
      }
      stream.update(text, false, 'smooth')
      expect(output.at(-1)).toBe(text)
      expect(output.every(value => text.startsWith(value) && boundaries.has(value.length)),
        JSON.stringify({ text, stride, output })).toBe(true)
    }
  }
})

test('a synchronous subscriber can dispose or enqueue fresh text without leaking a frame', () => {
  for (const operation of ['dispose', 'append', 'replace', 'flush'] as const) {
    const clock = new Clock()
    let first = true
    const stream = new FrameText('', clock, () => {
      if (!first) return
      first = false
      if (operation === 'dispose') stream.dispose()
      if (operation === 'append') stream.update('sample text and more', true, 'smooth')
      if (operation === 'replace') stream.update('replacement', true, 'smooth')
      if (operation === 'flush') stream.flush()
    })
    stream.update('sample text', true, 'smooth')
    clock.advance(16)
    expect(clock.callbacks.size, operation).toBe(operation === 'append' ? 1 : 0)
    for (let frame = 0; frame < 10; frame++) clock.advance(16)
    expect(clock.callbacks.size).toBe(0)
  }
})

test.each(['fade', 'smooth'] as const)('%s checks the complete UTF-16 prefix and flushes corrections synchronously', motion => {
  const prefix = '中文 👩🏽‍💻\r\n'.repeat(512) + '~~~js\n'
  const { stream, clock, output } = fixture(prefix)
  stream.update(prefix + '\ud83d', true, motion)
  stream.update(prefix + '👋\n~~~', true, motion)
  expect(output).toEqual([])
  expect(clock.callbacks.size).toBe(1)
  const corrected = prefix + '👀\n~~~元'
  stream.update(corrected, true, motion)
  expect(output).toEqual([corrected])
  expect(clock.callbacks.size).toBe(0)
  stream.update(prefix, true, motion)
  expect(output).toEqual([corrected, prefix])
  stream.update(prefix + '结束', false, motion)
  clock.advance(100)
  expect(output.at(-1)).toBe(prefix + '结束')
  expect(clock.callbacks.size).toBe(0)
})
