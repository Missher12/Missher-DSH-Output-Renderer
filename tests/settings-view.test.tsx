import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { Settings } from '../src/client/Settings.tsx'
import type { PreferencesController } from '../src/client/settings.ts'
import { DEFAULTS } from '../src/preferences.ts'
import { zh } from '../src/client/locales.ts'

vi.mock('../src/client/stream.tsx', () => ({ StreamMarkdown: ({ text }: { text: string }) => <p>{text}</p> }))
vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({
  Button: ({ children, disabled }: { children: ReactNode; disabled?: boolean }) => <button disabled={disabled}>{children}</button>,
  IconCheckOutlineMedium: () => <svg />,
  SegmentedControl: ({ className, label, options, value, disabled }: { className: string; label: string; value: string; disabled: boolean
    options: { label: string; value: string }[] }) =>
    <div className={className} role="tablist" aria-label={label}><span aria-hidden="true" />{options.map(item =>
      <button key={item.value} role="tab" aria-selected={value === item.value} disabled={disabled}>{item.label}</button>)}</div>,
}))

type Props = ComponentProps<typeof Settings>
type State = ReturnType<PreferencesController['store']['getSnapshot']>

function unused(): never { throw new Error('Settings requested an unrelated host capability') }

function renderStatus(value: Partial<State>) {
  const state: State = { value: DEFAULTS, status: 'ready', ready: true, writable: true, saving: false, error: false, ...value }
  const props: Props = {
    close: unused, useOutputPreferences: selector => selector(state), setPreference: async () => {},
    t: key => zh[key], outputText: key => zh[key],
    useWorkspaces: unused, useSessions: unused, useSessionStatus: unused, useSessionRetainInfo: unused,
  }
  const html = renderToStaticMarkup(<Settings {...props} />)
  const status = html.match(/<div class="dsh-output-settings-status"[^>]*>([^<]*)<\/div>/u)
  if (!status) throw new Error('Settings did not render its status region')
  return { text: status[1], error: status[0].includes('data-error="true"') }
}

test('connection state takes precedence over a previous save failure until reconnection finishes', () => {
  expect(renderStatus({ error: true })).toEqual({ text: zh.failed, error: true })
  expect(renderStatus({ status: 'unavailable', ready: false, writable: false, error: true }))
    .toEqual({ text: zh.unavailable, error: false })
  expect(renderStatus({ status: 'loading', ready: false, writable: false, error: true }))
    .toEqual({ text: zh.loading, error: false })
  expect(renderStatus({ status: 'ready', ready: true, writable: true, error: true }))
    .toEqual({ text: zh.failed, error: true })
  expect(renderStatus({ status: 'ready', ready: true, writable: true, error: false }))
    .toEqual({ text: zh.saved, error: false })
})

test('a read-only connection reports unavailable without stale failure styling', () => {
  expect(renderStatus({ writable: false, error: true })).toEqual({ text: zh.unavailable, error: false })
})

test('saving status remains neutral after retrying a failed change', () => {
  expect(renderStatus({ saving: true, error: false })).toEqual({ text: zh.saving, error: false })
  expect(renderStatus({ saving: false, error: false })).toEqual({ text: zh.saved, error: false })
})

/** Full settings markup, so the preview itself can be inspected. */
function renderSettings(value: Partial<State>) {
  const state: State = { value: DEFAULTS, status: 'ready', ready: true, writable: true, saving: false, error: false, ...value }
  const props: Props = {
    close: unused, useOutputPreferences: selector => selector(state), setPreference: async () => {},
    t: key => zh[key], outputText: key => zh[key],
    useWorkspaces: unused, useSessions: unused, useSessionStatus: unused, useSessionRetainInfo: unused,
  }
  return renderToStaticMarkup(<Settings {...props} />)
}

test('the concise preview folds through the same shared control the live seat uses', () => {
  const html = renderSettings({ value: { ...DEFAULTS, layout: 'cards' } })
  expect(html).toContain('data-output-process-toggle')
  expect(html).toContain('aria-expanded="false"')
  expect(html).toContain(zh.previewSample)
  expect(html).toContain(zh.collapsedDefault)
  expect(html).not.toContain(zh.alwaysOpen)
  expect(html).toContain(zh.thinkingHintConcise)
  // The concise sample describes folding; it must not keep the fully-expanded note.
  expect(html).toContain(zh.noteConcise)
  expect(html).not.toContain(zh.note)
  // The preview is labelled sample content; it never claims a live thinking phase.
  expect(html).toContain(zh.previewElapsed)
  expect(html).toContain(zh.webSearchDone)
  expect(html).not.toContain(zh.thinkingRunning)
})

test.each(['reader', 'process', 'checklist'] as const)('%s still previews the reasoning fully expanded', layout => {
  const html = renderSettings({ value: { ...DEFAULTS, layout } })
  expect(html).not.toContain('data-output-process-toggle')
  expect(html).toContain(zh.thinkingHint)
  expect(html).toContain(zh.alwaysOpen)
  // Only the reader preview reuses the fully-expanded note. The process previews carry their own
  // two real sample notes, which is the evidence these layouts actually need.
  if (layout === 'reader') {
    expect(html).toContain(zh.note)
  } else {
    expect(html).toContain(zh.processNote)
    expect(html).toContain(zh.verificationNote)
    expect(html).not.toContain(zh.note)
  }
})

test.each(['reader', 'cards', 'process', 'checklist'] as const)('%s uses native choices and a single linked preview', layout => {
  const html = renderSettings({ value: { ...DEFAULTS, layout, textSize: 'large', density: 'tight' } })
  expect(html).not.toMatch(/<(select|details)\b|role="combobox"|aria-haspopup="listbox"/u)
  expect(html.match(/type="radio"/gu)).toHaveLength(6)
  expect(html.match(/checked=""/gu)).toHaveLength(2)
  expect(html).toContain('data-choice="' + layout + '"><input')
  const expansion = layout === 'cards' ? zh.collapsedDefault : zh.alwaysOpen
  expect(html).toContain(zh[layout] + ' · ' + expansion)
  expect(html.indexOf(zh.layout)).toBeLessThan(html.indexOf(zh.previewSample))
  expect(html.indexOf(zh.previewSample)).toBeLessThan(html.indexOf(zh.reading))
  expect(html.match(/role="tablist"/gu)).toHaveLength(layout === 'cards' ? 3 : 2)
  expect(html.includes('aria-label="' + zh.searchSources + '"')).toBe(layout === 'cards')
  expect(html).toContain('aria-selected="true">16 px</button>')
  expect(html).toContain('aria-selected="true">' + zh.tight + '</button>')
  expect(html).toContain('data-output-density="tight" data-output-text-size="large"')
})

test('read-only output preferences lock both radio groups and the native segments', () => {
  const html = renderSettings({ writable: false, value: { ...DEFAULTS, layout: 'cards' } })
  expect(html.match(/<fieldset disabled=""/gu)).toHaveLength(2)
  expect(html.match(/role="tab"[^>]+disabled=""/gu)).toHaveLength(7)
})

test('reading preferences keep circular pill ends without changing the surrounding DSH corners', () => {
  const html = renderSettings({ value: { ...DEFAULTS, layout: 'cards' } })
  const { window } = new JSDOM(html)
  try {
    const { document } = window
    const sheet = document.createElement('style')
    sheet.textContent = '* { corner-shape: superellipse(1.5) }' + readFileSync('src/client/styles.css', 'utf8')
    document.head.append(sheet)
    const corner = (el: Element) => window.getComputedStyle(el).getPropertyValue('corner-shape')
    const pills = document.querySelectorAll('[role="tablist"], [role="tablist"] > span[aria-hidden], [role="tab"]')
    expect(pills).toHaveLength(13)
    for (const el of pills) expect(corner(el)).toBe('round')
    for (const el of document.querySelectorAll('.dsh-output-choice, .dsh-output-fields')) {
      expect(corner(el)).toBe('superellipse(1.5)')
    }
  } finally {
    window.close()
  }
})
