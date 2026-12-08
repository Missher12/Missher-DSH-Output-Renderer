// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { DEFAULTS, LAYOUTS, PACKAGE_ID } from '../src/preferences.ts'
import { apply } from '../src/client/index.ts'
import type { OutputInjected } from '../src/client/Assistant.tsx'

vi.mock('../src/client/styles.css', () => ({ default: '/* inert during this lifecycle unit */' }))
vi.mock('../src/client/Assistant.tsx', () => ({ Assistant: () => null }))
vi.mock('../src/client/Settings.tsx', () => ({ Settings: () => null }))
vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({ Button: () => null }))

const MARKER = 'data-dsh-output-renderer'
const CSS = 'style[data-plugin-css="output-renderer"]'

/**
 * What one slot-injection callback may return, exactly as the registry documents it: a single
 * disposer or an iterable of them. Both arms exist in production, so both must be normalized.
 */
type SlotInjectionEffect = (() => void) | Iterable<() => void>

interface Overrides {
  slots?: unknown
  locale?: unknown
  configForms?: unknown
  /** Replaces what `configForms.get()` resolves, including `undefined` for "no form at all". */
  form?: unknown
  chatFileMentions?: unknown
  sessions?: unknown
}

/**
 * Minimal client context that owns real resources: a Cordis-style fiber effect ledger, slot
 * declarations with their active contributions, registrations that can be withdrawn, and the
 * namespace subscription. Every resource is revoked by an explicit disposer, so unloading the
 * fiber is observable instead of being papered over by deleting DOM nodes afterwards.
 *
 * It models the not-yet-declared path of `slots.inject`, which is what every case here exercises.
 */
function host(overrides: Overrides = {}) {
  let snapshot = { value: { ...DEFAULTS }, base: DEFAULTS, user: {}, revision: 0,
    writable: true, status: 'ready', mode: 'host' }
  const subscribers = new Set<() => void>()
  const effects: (() => void)[] = []
  const waits = new Map<string, () => SlotInjectionEffect>()
  const contributions = new Map<string, (() => void)[]>()
  const registered: string[] = []
  const registrations: { name: string; id?: string; key?: string; order?: number; priority?: number; locale?: string; inject?: (sessionId?: string) => OutputInjected }[] = []
  let unloaded = false

  const form = {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { subscribers.add(listener); return () => { subscribers.delete(listener) } },
    set: async () => true, mutate: async () => false, unset: async () => false,
  }

  /** Install one fiber effect; its cleanup joins the ledger Cordis unwinds on fiber unload. */
  const installEffect = (create: () => unknown): (() => void) => {
    const cleanup = create()
    const run = typeof cleanup === 'function' ? cleanup as () => void : (): void => {}
    let done = false
    const dispose = (): void => { if (done) return; done = true; run() }
    effects.push(dispose)
    return dispose
  }

  /** Normalize one injection result the way the registry does before it tears a declaration down. */
  const injectedDisposers = (effect: SlotInjectionEffect): (() => void)[] =>
    typeof effect === 'function' ? [effect] : [...effect]

  /** Reverse order, each disposer once: the declared teardown for an iterable injection effect. */
  const releaseContribution = (key: string): void => {
    const disposers = contributions.get(key)
    if (disposers === undefined) return
    contributions.delete(key)
    for (const dispose of [...disposers].reverse()) dispose()
  }

  const slots = {
    inject: (key: string, callback: () => SlotInjectionEffect): (() => void) => {
      if (unloaded) throw new Error(`slots.inject(${key}) after fiber unload`)
      waits.set(key, callback)
      let stopped = false
      const dispose = (): void => {
        if (stopped) return
        stopped = true
        waits.delete(key)
        releaseContribution(key)
      }
      effects.push(dispose)
      return dispose
    },
    register: (options: { name: string; key?: string; priority?: number; locale?: string; inject?: (sessionId?: string) => OutputInjected }) => {
      registered.push(options.name)
      registrations.push(options)
      let live = true
      return () => {
        if (!live) return
        live = false
        const at = registered.indexOf(options.name)
        if (at >= 0) registered.splice(at, 1)
        const registration = registrations.indexOf(options)
        if (registration >= 0) registrations.splice(registration, 1)
      }
    },
  }

  const faces: Record<string, unknown> = {
    effect: installEffect,
    get: (name: string) => overrides[name as keyof Overrides],
    slots,
    locale: { register: () => () => {}, bind: () => (key: string) => key },
    configForms: { get: () => 'form' in overrides ? overrides.form : form },
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (key === 'form') continue
    faces[key] = value
  }
  return {
    ctx: faces, waits, registered, registrations, subscribers, effects,
    sync: (value: Partial<typeof snapshot>) => { snapshot = { ...snapshot, ...value }; subscribers.forEach(listener => listener()) },
    /** Declare a slot the way the owning package would, installing its contribution once. */
    declare: (key: string): void => {
      const callback = waits.get(key)
      if (callback === undefined) throw new Error(`no pending slots.inject(${key}) to declare`)
      waits.delete(key)
      contributions.set(key, injectedDisposers(callback()))
    },
    /** Collapse that declaration the way the registry does: reverse order, once. */
    collapse: (key: string): void => { releaseContribution(key) },
    /** Unload the plugin fiber: every effect in reverse order, once, and idempotently. */
    dispose: (): void => {
      if (unloaded) return
      unloaded = true
      for (const dispose of [...effects].reverse()) dispose()
      effects.length = 0
    },
  }
}

const booted: ReturnType<typeof host>[] = []

const boot = (overrides: Overrides = {}) => {
  const created = host(overrides)
  booted.push(created)
  apply(created.ctx as unknown as Parameters<typeof apply>[0])
  return created
}

/** A resolved form that only exposes the methods listed. */
const partialForm = (...methods: readonly ('getSnapshot' | 'subscribe' | 'set')[]) => Object.fromEntries(methods.map(method => [method, method === 'set' ? async () => true : () => () => {}]))

afterEach(() => {
  const hosts = booted.splice(0)
  for (const created of hosts) created.dispose()
  vi.restoreAllMocks()
  // Unloading the fiber — not deleting nodes here — is what must restore every resource.
  for (const created of hosts) {
    expect(created.effects).toEqual([])
    expect(created.waits.size).toBe(0)
    expect(created.registered).toEqual([])
    expect(created.subscribers.size).toBe(0)
  }
  expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
})

test('native takeover starts only once the assistant seat is really registered and ends with it', () => {
  const created = boot()
  expect([...created.waits.keys()].sort()).toEqual(['conversation.chat.node', 'settings.section', 'tool.call.images', 'tool.call.toolview'])
  expect(created.registered).toEqual([])
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
  expect(document.head.querySelectorAll(CSS)).toHaveLength(1)

  created.declare('conversation.chat.node')
  expect(created.registrations.map(entry => entry.key)).toEqual(['assistant-step', 'turn-process'])
  expect(document.documentElement.getAttribute(MARKER)).toBe(DEFAULTS.layout)

  created.collapse('conversation.chat.node')
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
  expect(created.registered).toEqual([])
})

test('the marker follows the accepted layout for as long as the seat is live', () => {
  const created = boot()
  created.declare('conversation.chat.node')
  expect(document.documentElement.getAttribute(MARKER)).toBe('reader')
  created.sync({ value: { ...DEFAULTS, layout: 'cards' } })
  expect(document.documentElement.getAttribute(MARKER)).toBe('cards')
})

test('plugin removal restores the native marker across every layout and declaration order', () => {
  const chat = 'conversation.chat.node'
  const settings = 'settings.section'
  const search = 'tool.call.toolview'
  const images = 'tool.call.images'
  for (const order of [[chat, settings, search, images], [settings, images, search, chat], [images, search, chat, settings]]) {
    for (const layout of LAYOUTS) for (const previous of [null, 'previous-owner']) {
      if (previous !== null) document.documentElement.setAttribute(MARKER, previous)
      const created = boot()
      created.sync({ value: { ...DEFAULTS, layout } })
      let chatActive = false
      for (const seat of order) {
        created.declare(seat)
        chatActive ||= seat === chat
        expect(document.documentElement.getAttribute(MARKER)).toBe(chatActive ? layout : previous)
      }
      created.dispose()
      expect(document.documentElement.getAttribute(MARKER)).toBe(previous)
      expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
      document.documentElement.removeAttribute(MARKER)
    }
  }
})

test('the assistant shadow binds the public deliverables service to its own session', () => {
  const result = { resolve: vi.fn() }
  const forClosing = vi.fn(() => result)
  const created = boot({ chatFileMentions: { forClosing } })
  created.declare('conversation.chat.node')
  const registration = created.registrations.find(entry => entry.key === 'assistant-step')!
  const injected = registration.inject!('synthetic-modern-host')
  const owner = {} as Parameters<NonNullable<OutputInjected['fileMentions']>>[0]
  expect(injected.fileMentions!(owner)).toBe(result)
  expect(forClosing).toHaveBeenCalledWith(owner, 'synthetic-modern-host')
})

test('legacy hosts keep their common fileMentions prop when no deliverables service exists', () => {
  const created = boot()
  created.declare('conversation.chat.node')
  const registration = created.registrations.find(entry => entry.key === 'assistant-step')!
  expect(registration.inject!('synthetic-legacy-host')).not.toHaveProperty('fileMentions')
})

test('the assistant registration forwards native file menu triggers to the deliverables service', () => {
  const forClosing = vi.fn(() => undefined)
  const created = boot({ chatFileMentions: { forClosing } })
  created.declare('conversation.chat.node')
  const injected = created.registrations.find(entry => entry.key === 'assistant-step')!.inject!('menu-session')
  const owner = {} as Parameters<NonNullable<OutputInjected['fileMentions']>>[0]
  const trigger = () => ({ onContextMenu: vi.fn() })
  injected.fileMentions!(owner, trigger)
  expect(forClosing).toHaveBeenCalledWith(owner, 'menu-session', trigger)
})

test('file menu paths follow the current working directory and fall back to the session directory', () => {
  let current: string | undefined = '/synthetic/current'
  const created = boot({ sessions: {
    list: { getSnapshot: () => ({ byId: { 'path-session': { cwd: '/synthetic/original' } } }) },
    binding: () => ({ session: { projections: { faceOf: () => ({ getSnapshot: () => current }) } } }),
  } })
  created.declare('conversation.chat.node')
  const injected = created.registrations.find(entry => entry.key === 'assistant-step')!.inject!('path-session')
  expect(injected.resolveFilePath!('report.md')).toBe('/synthetic/current/report.md')
  current = undefined
  expect(injected.resolveFilePath!('report.md')).toBe('/synthetic/original/report.md')
})

test('a preset document value is restored instead of assumed absent', () => {
  document.documentElement.setAttribute(MARKER, 'previous-owner')
  const created = boot()
  created.declare('conversation.chat.node')
  expect(document.documentElement.getAttribute(MARKER)).toBe('reader')
  created.collapse('conversation.chat.node')
  expect(document.documentElement.getAttribute(MARKER)).toBe('previous-owner')
  document.documentElement.removeAttribute(MARKER)
})

test('a declaration that never arrives leaves every native row in place', () => {
  const created = boot()
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
  expect(created.registered).toEqual([])
  created.declare('settings.section')
  created.collapse('settings.section')
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
})

test('the settings page registers on its own without a chat declaration', () => {
  const created = boot()
  created.declare('settings.section')
  expect(created.registered).toEqual(['settings.section'])
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
})

test('the original work-steps row is shadowed only while chat and the output settings page are available', () => {
  const general = 'settings.general.item'
  const settings = 'settings.section'
  const chat = 'conversation.chat.node'
  const created = host()
  booted.push(created)
  const listeners = new Map<string, () => void>()
  const native: { options: { id: string; order: number } }[] = []
  Object.assign(created.ctx.slots as object, {
    entries: (name: string) => [
      ...(name === general ? native : []),
      ...created.registrations.filter(record => record.name === name).map(options => ({ options })),
    ],
    subscribe: (name: string, listener: () => void) => {
      listeners.set(name, listener)
      return () => listeners.delete(name)
    },
  })
  apply(created.ctx as unknown as Parameters<typeof apply>[0])
  expect(created.waits.has(general)).toBe(false)
  created.declare(chat)
  created.declare(general)
  expect(created.registrations.some(record => record.name === general)).toBe(false)

  created.declare(settings)
  listeners.get(settings)!()
  expect(created.registrations.some(record => record.name === general)).toBe(false)
  native.push({ options: { id: 'transcript-view', order: 12 } })
  listeners.get(general)!()
  expect(created.registrations.find(record => record.name === general)).toEqual({
    name: general, id: 'transcript-view', order: 12, priority: -10, locale: 'missher.output-renderer',
  })

  created.collapse(settings)
  listeners.get(settings)!()
  expect(created.registrations.some(record => record.name === general)).toBe(false)
  created.collapse(chat)
  expect(listeners.size).toBe(0)
})

test('a host missing a required face is named and left completely untouched', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const created = boot({ locale: { register: () => () => {} } })
  expect(created.waits.size).toBe(0)
  expect(created.registered).toEqual([])
  expect(created.effects).toEqual([])
  expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
  expect(error).toHaveBeenCalledOnce()
  expect(String(error.mock.calls[0]![0])).toContain(PACKAGE_ID)
  expect(String(error.mock.calls[0]![0])).toContain('locale.register/bind')
})

test('a host with no client services at all is diagnosed instead of throwing', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const created = boot({ slots: undefined, locale: undefined, configForms: undefined })
  expect(created.registered).toEqual([])
  expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
  expect(error).toHaveBeenCalledOnce()
  const message = String(error.mock.calls[0]![0])
  expect(message).toContain('slots.inject/register')
  expect(message).toContain('locale.register/bind')
  expect(message).toContain('configForms.get')
})

test.each(['getSnapshot', 'subscribe', 'set'] as const)('a resolved form without %s is named and left untouched', missingMethod => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const methods = (['getSnapshot', 'subscribe', 'set'] as const).filter(method => method !== missingMethod)
  const created = boot({ form: partialForm(...methods) })
  expect(created.waits.size).toBe(0)
  expect(created.registered).toEqual([])
  expect(created.effects).toEqual([])
  expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
  expect(error).toHaveBeenCalledOnce()
  const message = String(error.mock.calls[0]![0])
  expect(message).toContain(`configForms.get().${missingMethod}`)
  expect(message).not.toContain('loading')
})

test('a config service that resolves no form at all is reported once, not per method', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const created = boot({ form: undefined })
  expect(created.waits.size).toBe(0)
  expect(created.effects).toEqual([])
  expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
  expect(error).toHaveBeenCalledOnce()
  const message = String(error.mock.calls[0]![0])
  expect(message).toContain('configForms.get()')
  expect(message).not.toContain('getSnapshot')
  expect(message).not.toContain('subscribe')
})

test('the web search view shadows its keyed Tool slot at a lower priority and leaves on collapse', () => {
  const created = boot()
  created.declare('tool.call.toolview')
  expect(created.registered).toEqual(['tool.call.toolview', 'tool.call.toolview'])
  expect(created.registrations).toEqual([
    { name: 'tool.call.toolview', key: 'web_search', priority: -10, locale: 'missher.output-renderer', inject: expect.any(Function) },
    { name: 'tool.call.toolview', key: 'report_stage_progress', priority: -10, inject: expect.any(Function) },
  ])
  const store = created.registrations[0]!.inject!().hooks.outputPreferences
  created.sync({ value: { ...DEFAULTS, layout: 'cards', searchSources: 'hidden' } })
  expect(store.getSnapshot().value.searchSources).toBe('hidden')
  // The Tool view does not participate in the assistant takeover marker.
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
  created.collapse('tool.call.toolview')
  expect(created.registered).toEqual([])
})

test('the image row shadows the native read_image view only while its gallery slot is available', () => {
  const created = boot()
  created.declare('tool.call.toolview')
  expect(created.registrations.map(entry => entry.key)).toEqual(['web_search', 'report_stage_progress'])
  created.declare('tool.call.images')
  expect(created.registrations.map(entry => entry.key)).toEqual(['web_search', 'report_stage_progress', 'read_image'])
  created.collapse('tool.call.images')
  expect(created.registrations.map(entry => entry.key)).toEqual(['web_search', 'report_stage_progress'])
})

test('a form still waiting for its first accepted section is installed, not treated as missing', () => {
  const created = boot({ form: {
    getSnapshot: () => ({ value: undefined, base: undefined, user: undefined, revision: undefined,
      writable: false, status: 'loading' }),
    subscribe: () => () => {},
    set: async () => false,
  } })
  expect([...created.waits.keys()].sort()).toEqual(['conversation.chat.node', 'settings.section', 'tool.call.images', 'tool.call.toolview'])
  expect(document.head.querySelectorAll(CSS)).toHaveLength(1)
  created.declare('conversation.chat.node')
  expect(created.registrations.map(entry => entry.key)).toEqual(['assistant-step', 'turn-process'])
  expect(document.documentElement.getAttribute(MARKER)).toBe(DEFAULTS.layout)
})

test('unloading the plugin fiber clears pending waits, registrations, subscriptions, style and marker', () => {
  const created = boot()
  created.declare('conversation.chat.node')
  expect(created.registrations.map(entry => entry.key)).toEqual(['assistant-step', 'turn-process'])
  expect(created.subscribers.size).toBe(1)
  expect(document.documentElement.getAttribute(MARKER)).toBe(DEFAULTS.layout)
  expect(document.head.querySelectorAll(CSS)).toHaveLength(1)

  created.dispose()

  expect(created.waits.size).toBe(0)
  expect(created.registered).toEqual([])
  expect(created.subscribers.size).toBe(0)
  expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)

  // A declaration arriving after unload has no pending injection left to run.
  expect(() => created.declare('settings.section')).toThrow()
  // Unloading again must not run a second teardown pass.
  created.dispose()
  expect(created.registered).toEqual([])
  expect(created.subscribers.size).toBe(0)
  expect(document.head.querySelectorAll(CSS)).toHaveLength(0)
  expect(document.documentElement.hasAttribute(MARKER)).toBe(false)
})
