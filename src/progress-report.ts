export const PROGRESS_TOOL = 'report_stage_progress'
export const PROGRESS_MESSAGE_LIMIT = 600

export interface ProgressReport {
  message: string
}

export function progressReport(value: unknown): ProgressReport | undefined {
  if (typeof value !== 'object' || value === null) return
  // An older chat may teach the model the previous call shape as well as record it in history.
  const input = 'message' in value ? value.message : legacyMessage(value)
  if (typeof input !== 'string') return
  const message = input.trim()
  if (message && message.length <= PROGRESS_MESSAGE_LIMIT) return { message }
}

function legacyMessage(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) return
  const { finding, next } = value as { finding?: unknown; next?: unknown }
  if (typeof finding !== 'string' || typeof next !== 'string') return
  const first = finding.trim()
  const second = next.trim()
  if (!first || !second) return
  const cjk = /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(first + second)
  const punctuation = /[.!?。！？；：…]$/u.test(first) ? '' : cjk ? '。' : '.'
  return first + punctuation + (cjk ? '' : ' ') + second
}

export function reportedProgress(value: { meta?: unknown; isError?: boolean }): string | undefined {
  if (value.isError) return
  const recorded = value.meta as { stageProgress?: unknown } | undefined
  const progress = recorded?.stageProgress
  return progressReport(progress)?.message
}
