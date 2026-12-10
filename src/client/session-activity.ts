import type { ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { OutputKey } from './locales.ts'

type Operation = 'list' | 'read' | 'send' | 'wait'
type SessionActivity = {
  op: Operation
  action: OutputKey
  icon: 'session' | 'read' | 'send' | 'wait'
}

const activities = new Map<string, SessionActivity>([
  ['session_list', { op: 'list', action: 'activityListSessions', icon: 'session' }],
  ['session_read', { op: 'read', action: 'activityReadSession', icon: 'read' }],
  ['session_send', { op: 'send', action: 'activitySendSession', icon: 'send' }],
  ['session_wait', { op: 'wait', action: 'activityWaitSession', icon: 'wait' }],
])

export function sessionActivity(name: string): SessionActivity | undefined {
  return activities.get(name)
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
}

function waitLabel(reason: unknown): OutputKey | undefined {
  switch (reason) {
    case 'idle': return 'sessionWaitIdle'
    case 'input-required': return 'sessionWaitInput'
    case 'timeout': return 'sessionWaitTimeout'
  }
}

function receiptLabel(op: Operation, status: unknown): OutputKey | undefined {
  switch (op) {
    case 'list': return status === 'listed' ? 'sessionListed' : undefined
    case 'read': return status === 'read' ? 'sessionRead' : undefined
    case 'send':
      if (status === 'accepted') return 'sessionSent'
      if (status === 'not-accepted') return 'sessionSendRefused'
      return
    case 'wait': return waitLabel(status)
  }
}

function historicResult(call: ToolResultNode): Record<string, unknown> | undefined {
  // Older Bridge versions only recorded a single JSON text block. Its rendered value is capped at 60,000 characters.
  const block = call.content?.[0]
  if (call.content?.length !== 1 || block?.type !== 'text' || typeof block.text !== 'string' || block.text.length > 60_000) return
  try { return record(JSON.parse(block.text)) } catch { return undefined }
}

export function sessionResultLabel(op: Operation, call: ToolResultNode): OutputKey | undefined {
  const receipt = record(record(call.meta)?.sessionBridge)
  if (receipt?.v === 1 && receipt.op === op) {
    const label = receiptLabel(op, receipt.status)
    if (label) return label
  }

  const value = historicResult(call)
  if (!value) return
  if (op === 'list') {
    if (typeof value.self === 'string' && Array.isArray(value.sessions) && typeof value.truncated === 'boolean') return 'sessionListed'
    return
  }
  if (typeof value.session_id !== 'string' || !value.session_id) return
  switch (op) {
    case 'read':
      if (Array.isArray(value.turns) && Number.isSafeInteger(value.total_turns) && typeof value.truncated === 'boolean') return 'sessionRead'
      return
    case 'send':
      if (typeof value.delivered === 'boolean') return value.delivered ? 'sessionSent' : 'sessionSendRefused'
      return
    case 'wait': return waitLabel(value.reason)
  }
}
