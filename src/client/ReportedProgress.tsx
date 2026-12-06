import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import { reportedProgress } from '../progress-report.ts'
import type { OutputInjected } from './Assistant.tsx'
import type { Translate } from './locales.ts'
import type { ToolViewOwner } from './websearch.ts'

export function ProgressMarkdown({ text, t, running = false }: { text: string; t: Translate; running?: boolean }) {
  return <MarkdownText text={text} streaming={running} variant="compact" labels={{
    code: { copyLabel: t('copy'), copiedLabel: t('copied'),
      toolbarLabels: { codeLabel: t('code'), wrapLabel: t('wrap'), unwrapLabel: t('unwrap') } },
    footnotes: t('footnotes'),
  }} />
}

export function ReportedProgress({ phase, block, outputText }: ToolViewOwner & InjectFace<Pick<OutputInjected, 'outputText'>>) {
  const text = phase === 'result' ? reportedProgress(block) : undefined
  return text ? <div className="dsh-output-summary"><ProgressMarkdown text={text} t={outputText} /></div> : null
}
