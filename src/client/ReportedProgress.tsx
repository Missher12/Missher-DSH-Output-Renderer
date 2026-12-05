import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import { reportedProgress } from '../progress-report.ts'
import type { OutputInjected } from './Assistant.tsx'
import type { ToolViewOwner } from './websearch.ts'

export function ReportedProgress({ phase, block, useOutputPreferences }: ToolViewOwner & InjectFace<Pick<OutputInjected, 'hooks'>>) {
  const { layout, summaryMode, textSize } = useOutputPreferences(state => state.value)
  const text = phase === 'result' ? reportedProgress(block) : undefined
  if (!text || layout === 'cards' && summaryMode !== 'along') return null
  return <p className="dsh-output-summary" data-output-summary-source="assistant" data-output-text-size={textSize}>{text}</p>
}
