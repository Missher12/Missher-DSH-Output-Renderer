export const PROGRESS_TOOL = 'report_stage_progress'
export const PROGRESS_FIELD_LIMIT = 180

export interface ProgressReport {
  finding: string
  next: string
}

export function progressReport(value: unknown): ProgressReport | undefined {
  if (typeof value !== 'object' || value === null) return
  const { finding, next } = value as Partial<ProgressReport>
  if (typeof finding !== 'string' || typeof next !== 'string') return
  const report = { finding: finding.trim(), next: next.trim() }
  if ([report.finding, report.next].every(text => text.length > 0 && text.length <= PROGRESS_FIELD_LIMIT)) return report
}

export function reportedProgress(value: { meta?: unknown; isError?: boolean }): string | undefined {
  if (value.isError) return
  const recorded = value.meta as { stageProgress?: unknown } | undefined
  const report = progressReport(recorded?.stageProgress)
  return report && `${report.finding} ${report.next}`
}
