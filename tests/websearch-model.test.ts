import { expect, test } from 'vitest'
import { readWebSearch, type WebSearchBlock } from '../src/client/websearch.ts'

const url = 'https://react.dev/reference/react/use'

test('only parsed HTTP(S) sources can become links across input orders and statuses', () => {
  const accepted = ['http://example.com/a', 'https://example.org/b', '  HtTpS://example.net  ']
  const rejected = ['about:blank', 'file:///tmp/example', '/local', 'data:text/plain,test', 'ftp://example.net', 'https:']
  const urls = [...accepted, ...rejected]
  for (let rotation = 0; rotation < urls.length; rotation++) {
    const order = [...urls.slice(rotation), ...urls.slice(0, rotation)]
    const sources = order.map((url, index) => ({ url, title: `  标题 ${index}  ` }))
    for (const truncated of [false, true]) {
      const input = { sources, truncated }
      const model = readWebSearch('result', result({ meta: input }))
      expect(model.sources.map(source => source.url)).toEqual(order)
      expect(model.sources.map(source => source.href)).toEqual(order.map(url => accepted.includes(url) ? url : undefined))
      expect(model.sources.map(source => source.title)).toEqual(sources.map(source => source.title.trim()))
      expect(model.truncated).toBe(truncated)
      expect(readWebSearch('result', result({ meta: input, isError: true })).sources).toEqual([])
      for (const phase of ['preparing', 'start'] as const) {
        expect(readWebSearch(phase, result({ meta: input })).sources).toEqual([])
      }
    }
  }
})

function result(overrides: Partial<WebSearchBlock> = {}): WebSearchBlock {
  return {
    kind: 'tool-result',
    name: 'web_search',
    call: { name: 'web_search', argsRaw: JSON.stringify({ queries: ['React 19 use()', 'server components'] }) },
    ...overrides,
  }
}

function meta(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { sources: [{ url, title: 'use – React' }], truncated: false, ...overrides }
}

test('preparing keeps the query empty and exposes no sources', () => {
  const model = readWebSearch('preparing', { name: 'web_search', phase: 'preparing' })
  expect(model).toMatchObject({ phase: 'preparing', query: '', sources: [], valid: false, isError: false, isChild: false })
})

test('start parses the joined queries and never claims a valid result', () => {
  const model = readWebSearch('start', {
    name: 'web_search',
    phase: 'start',
    argsRaw: JSON.stringify({ queries: ['React 19', 'server components'] }),
  })
  expect(model).toMatchObject({ phase: 'start', query: 'React 19 · server components', valid: false })
})

test('a complete result projects sources, domains, letters, safe hrefs and truncation', () => {
  const model = readWebSearch('result', result({ meta: meta({
    sources: [
      { url: 'https://www.react.dev/reference/react/use', title: 'use – React', snippet: 'Read a Promise.' },
      { url: 'https://nextjs.org/docs/app', title: 'Server Components · Next.js', publishedAt: '2026-10-01' },
    ],
    truncated: true,
  }) }))
  expect(model.phase).toBe('result')
  expect(model.valid).toBe(true)
  expect(model.truncated).toBe(true)
  expect(model.query).toBe('React 19 use() · server components')
  expect(model.sources).toHaveLength(2)
  expect(model.sources[0]).toMatchObject({ url: 'https://www.react.dev/reference/react/use',
    href: 'https://www.react.dev/reference/react/use', domain: 'react.dev', letter: 'R', title: 'use – React' })
  expect(model.sources[0]!.hue).toBeGreaterThanOrEqual(0)
  expect(model.sources[0]!.hue).toBeLessThan(360)
  expect(model.sources[1]).toMatchObject({ domain: 'nextjs.org', publishedAt: '2026-10-01' })
  expect(model.sources[1]!.hue).toBeGreaterThanOrEqual(0)
  expect(model.sources[1]!.hue).toBeLessThan(360)
})

test('an empty source list is a valid empty result rather than malformed metadata', () => {
  const model = readWebSearch('result', result({ meta: meta({ sources: [] }) }))
  expect(model).toMatchObject({ valid: true, sources: [], truncated: false, isError: false })
})

test('non-http source URLs are kept as data but never exposed as an external target', () => {
  const model = readWebSearch('result', result({ meta: meta({ sources: [{ url: 'javascript:alert(1)', title: 'Unsafe' }] }) }))
  expect(model.valid).toBe(true)
  expect(model.sources[0]!.href).toBeUndefined()
  expect(model.sources[0]!.domain).toBe('')
})

test('malformed metadata falls back instead of inventing sources', () => {
  for (const value of [
    undefined,
    { sources: [] },
    { sources: [{ url: 1 }], truncated: false },
    { sources: [{ url }], truncated: 'no' },
    { sources: [{ url }], truncated: false, answer: 12 },
  ]) {
    const model = readWebSearch('result', result({ meta: value }))
    expect(model.valid).toBe(false)
    expect(model.sources).toEqual([])
  }
})

test('blank optional strings remain valid optional fields', () => {
  const model = readWebSearch('result', result({ meta: meta({ sources: [{ url, title: '  ', snippet: ' ', publishedAt: '' }] }) }))
  expect(model.valid).toBe(true)
  expect(model.sources[0]!.title).toBeUndefined()
  expect(model.sources[0]!.snippet).toBeUndefined()
  expect(model.sources[0]!.publishedAt).toBeUndefined()
})

test('a settled failure exposes only a trimmed, capped reason and the flattened output', () => {
  const model = readWebSearch('result', result({
    isError: true,
    error: { reason: `  ${'x'.repeat(300)}  ` },
    content: [{ type: 'text', text: 'provider detail' }],
    meta: meta(),
  }))
  expect(model.isError).toBe(true)
  expect(model.valid).toBe(false)
  expect(model.errorDetail).toHaveLength(241)
  expect(model.errorDetail?.endsWith('…')).toBe(true)
  expect(model.output).toBe('provider detail')
})

test('a result with a missing call head keeps sources and leaves the query empty', () => {
  const model = readWebSearch('result', result({ call: null, meta: meta() }))
  expect(model.valid).toBe(true)
  expect(model.query).toBe('')
  expect(model.sources).toHaveLength(1)
})

test('a PTC child is marked so the view can keep the compact row', () => {
  const model = readWebSearch('result', result({ parentCallId: 'parent', meta: meta() }))
  expect(model.isChild).toBe(true)
  expect(model.valid).toBe(true)
})

test('malformed argument JSON and non-object arguments never throw', () => {
  expect(readWebSearch('start', { name: 'web_search', phase: 'start', argsRaw: '{' }).query).toBe('')
  expect(readWebSearch('start', { name: 'web_search', phase: 'start', argsRaw: '[]' }).query).toBe('')
})

test('flattened fallback output is capped', () => {
  const model = readWebSearch('result', result({ meta: undefined, content: [{ type: 'text', text: 'x'.repeat(5000) }] }))
  expect(model.output).toHaveLength(4001)
  expect(model.output.endsWith('…')).toBe(true)
})

test('a valid root search does not read unused fallback content', () => {
  const block = result({ meta: meta() })
  Object.defineProperty(block, 'content', { get() { throw new Error('unused fallback content was read') } })
  expect(readWebSearch('result', block)).toMatchObject({ valid: true, output: '' })
})

test('fallback truncation does not read blocks beyond the displayed prefix', () => {
  const unread = { type: 'text', get text(): string { throw new Error('truncated block was read') } }
  const model = readWebSearch('result', result({ content: [{ type: 'text', text: 'x'.repeat(5000) }, unread] }))
  expect(model.output).toBe(`${'x'.repeat(4000)}…`)
})

test('fallback text preserves empty blocks and exact-limit separators', () => {
  const output = (texts: string[]) => readWebSearch('result', result({
    content: texts.map(text => ({ type: 'text', text })),
  })).output
  expect(output(['', 'value', ''])).toBe('\nvalue\n')
  expect(output(['x'.repeat(4000)])).toBe('x'.repeat(4000))
  expect(output(['x'.repeat(4000), ''])).toBe(`${'x'.repeat(4000)}…`)
  expect(output(['x'.repeat(3999), 'value'])).toBe(`${'x'.repeat(3999)}\n…`)
})
