import { useMemo, useSyncExternalStore } from 'react'
import type { ChatNode, ChatNodeStore, ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { SystemEntry, Timeline } from './stage-summary.ts'

// DSH adds section metadata after the minimum supported SDK. Only these updates
// are visible in Chat. Never copy the opaque, complete request prompt.
type Change = {
  name: string
  change: 'added' | 'updated' | 'cleared' | 'reordered' | 'removed' | 'unchanged'
  notices: readonly string[]
  text: string
}
type Sections = { reset: boolean; notices: readonly string[]; changes: readonly Change[] }
type Prompt = ChatNode<'system-prompt'> & { data: { message?: Sections } }
type Translate = (key: string, args?: { name: string } | { count: number }) => string

export function usePromptUpdates(nodes: ChatNodeStore, keys: readonly string[]) {
  // Visibility can change without replacing data when older history loads.
  const store = useMemo(() => {
    const sources = keys.filter(key => (nodes.get(key) as ChatNode | undefined)?.kind === 'system-prompt')
      .map(key => ({ key, source: nodes.source(key) }))
    let current = new Map<string, Sections>()
    return {
      subscribe(listener: () => void) {
        const dispose = sources.map(({ source }) => source.subscribe(listener))
        return () => dispose.forEach(stop => stop())
      },
      getSnapshot() {
        if (!sources.length) return current
        const next = new Map<string, Sections>()
        for (const { key, source } of sources) {
          const node = source.getSnapshot() as Prompt | undefined
          if (node?.kind === 'system-prompt' && node.visibility === 'visible' && node.data.update && node.data.message) {
            next.set(key, node.data.message)
          }
        }
        if (next.size !== current.size || [...next].some(([key, message]) => current.get(key) !== message)) current = next
        return current
      },
    }
  }, [nodes, keys])
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

// Prompt events have no timestamp. Use the host's ordered seats for this segment,
// leaving the live tool projection and its streaming cache untouched.
export function withPromptUpdates(timeline: Timeline, nodes: ChatNodeStore, keys: readonly string[],
  updates: ReadonlyMap<string, Sections>, translate: ChatNodeViewProps<'turn-process'>['t']): Timeline {
  // These chat locale keys ship with the sectioned event in DSH 0.4.
  const t = translate as unknown as Translate
  if (!updates.size) return timeline
  const positions = new Map<string, number>()
  const system = timeline.system.slice()
  for (const [index, key] of keys.entries()) {
    const node = nodes.get(key) as ChatNode | undefined
    if (node?.kind === 'context') positions.set('context:' + node.data.seq, index)
    if (node?.kind === 'assistant-step') positions.set('step:' + node.data.step, index)
    const message = updates.get(key)
    if (!message) continue
    const names = message.changes.map(change => change.name)
    const name = names.length > 2 ? t('message.systemPromptSections', { count: names.length }) : names.join(', ')
    const parts = [
      message.reset && t('message.systemPromptReset'), ...message.notices,
      ...message.changes.flatMap(change => [
        t('message.systemSection.' + change.change, { name: change.name }), ...change.notices, change.text,
      ]),
    ]
    const id = 'prompt:' + key
    positions.set(id, index)
    system.push({ id, label: 'prompt', name, text: parts.filter(Boolean).join('\n') })
  }
  const order = (entry: SystemEntry) => positions.get(entry.id) ?? Infinity
  return { ...timeline, system: system.sort((a, b) => order(a) - order(b)) }
}
