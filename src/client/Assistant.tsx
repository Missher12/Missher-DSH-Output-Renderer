/** Replace only the public assistant-step seat; all other native seats remain. */
import { memo, useMemo } from 'react'
import type { HTMLAttributes, ReactNode } from 'react'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ChatNodeViewProps, TurnTailOwnerProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import { JsonBlock } from '@deepseek-ai/dsh-client-ui-primitives'
import { fileMediaUrl } from '@deepseek-ai/dsh-util-workspace-path'
import type { PreferencesController } from './settings.ts'
import type { Translate } from './locales.ts'
import { StreamMarkdown } from './stream.tsx'
import { StepLabel } from './StepLabel.tsx'
import { SessionImageGallery } from './SessionImageGallery.tsx'
import { ThinkingDisclosure, useThinkingOpen, type ThinkingStatus } from './Thinking.tsx'
import { turnAnswerStep } from './stage-summary.ts'

export type FileMenuTrigger = (path: string) => HTMLAttributes<HTMLElement>
type FileMentions = (owner: Parameters<ChatNodeViewProps<'assistant-step'>['fileMentions']>[0],
  getFileTriggerProps?: FileMenuTrigger) => ReturnType<ChatNodeViewProps<'assistant-step'>['fileMentions']>

export interface OutputInjected {
  hooks: { outputPreferences: ObservableSnapshot<ReturnType<PreferencesController['store']['getSnapshot']>> }
  outputText: Translate
  /** Viewed Session injected by the host; keeps disclosure and file actions scoped to this chat. */
  sessionId?: string
  /** Newer Chat owners expose this through the deliverables service, rather than common props. */
  fileMentions?: FileMentions
  resolveFilePath?: (path: string) => string
}
type ChatProps = ChatNodeViewProps<'assistant-step'> & InjectFace<OutputInjected>
type Props = Omit<ChatProps, 'fileMentions'> & {
  fileMentions?: FileMentions
  renderFactorySlot?: unknown
  sessionId?: string
  inTimeline?: boolean
  /** Optional public hook added after the pinned development SDK. */
  useContextMenu?: () => { getTriggerProps: (target: () => {
    kind: 'file'; value: { sessionId: string; path: string }
  }) => HTMLAttributes<HTMLElement> }
}

export const Assistant = memo(function Assistant({ node, groupPart, sessionId, useTurnData, openFile, renderMessageImages,
  renderFactorySlot, loadImage, fileMentions, resolveFilePath, useContextMenu, useOutputPreferences, outputText, t, inTimeline }: Props) {
  const { motion, layout, density, textSize } = useOutputPreferences(state => state.value)
  const getTriggerProps = useContextMenu?.().getTriggerProps
  const getFileTriggerProps = useMemo<FileMenuTrigger | undefined>(() =>
    getTriggerProps && resolveFilePath && sessionId ? path => getTriggerProps(() => ({
      kind: 'file', value: { sessionId, path: resolveFilePath(path) },
    })) : undefined, [getTriggerProps, resolveFilePath, sessionId])
  const data = node.data
  const running = data.status === 'running'
  // Only the final block can still grow. Earlier blocks are closed by the block after them,
  // so frame buffering must settle them instead of holding their last grapheme until the step ends.
  const streamingIndex = running ? data.blocks.length - 1 : -1
  // Concise chat uses the Turn's elapsed control for recorded thinking and tool activity.
  const concise = layout === 'cards'
  // The step status is not the thinking status: a running step that already appended text or a tool
  // call has finished its reasoning. Only the last block of a running step can still be growing.
  const reasoningLast = data.blocks[data.blocks.length - 1]?.kind === 'reasoning'
  const reasoningActive = running && reasoningLast
  // Keyed by seat identity, never by content: a delta, a new block or a status change keeps the
  // user's choice, while another session or step starts collapsed.
  const [thinkingOpen, toggleThinking] = useThinkingOpen(`${sessionId}:${data.turn}:${data.step}`, false)
  const thinkingBodyId = `dsh-output-thinking-${sessionId}-${data.turn}-${data.step}`.replace(/[^A-Za-z0-9_-]/gu, '-')
  const turn = node.location.kind === 'turn' || node.location.kind === 'step' ? node.location.turn : undefined
  const tail = useTurnData('turn-tail')
  const turnProcess = useTurnData('turn-process')
  const finalStep = turn?.steps.at(-1)?.data.get('assistant-step')
  const finalAnswer = turn?.status === 'closed' && turnAnswerStep(turnProcess?.answerStep, finalStep) === data.step
  const owner = useMemo<TurnTailOwnerProps | undefined>(() => {
    if (turn?.status !== 'closed' || !data.finalNode || tail?.closing?.finalNode.seq !== data.finalNode.seq) return undefined
    return { turn, seq: data.finalNode.seq, openFile }
  }, [turn, data.finalNode, tail, openFile])
  const mentions = useMemo(() => owner && typeof fileMentions === 'function' ? fileMentions(owner, getFileTriggerProps) : undefined,
    [owner, fileMentions, getFileTriggerProps])
  const labels = useMemo(() => ({ code: { copyLabel: t('copy'), copiedLabel: t('copied'),
    toolbarLabels: { codeLabel: t('codeBlock.title'), wrapLabel: t('codeBlock.wrap'), unwrapLabel: t('codeBlock.unwrap') } },
    footnotes: t('markdown.footnotes') }), [t])
  const pathImages = useMemo(() => ({ resolve(value: string) {
    let path: string
    try { path = decodeURIComponent(value.split(/[?#]/u)[0] ?? '') }
    catch (_error) { return undefined }
    return fileMediaUrl(document.baseURI, path)
  } }), [])
  const reasoning: ReactNode[] = []
  const response: ReactNode[] = []
  for (let index = 0; index < data.blocks.length; index++) {
    const block = data.blocks[index]!
    if (block.kind === 'tool-call' || (groupPart === 'reasoning' && block.kind !== 'reasoning')
      || (groupPart === 'response' && block.kind === 'reasoning')) continue
    if (block.kind === 'reasoning') {
      if (!block.text.trim()) continue
      reasoning.push(<StreamMarkdown key={index} text={block.text} running={index === streamingIndex}
        motion={motion} labels={labels} compact />)
    } else if (block.kind === 'text') {
      if (!block.text.trim()) continue
      response.push(<StreamMarkdown key={index} text={block.text} running={index === streamingIndex} motion={motion} labels={labels}
        mentions={mentions} pathImages={pathImages} />)
    } else if (block.kind === 'image') {
      const first = index
      const images = [{ attachment: block.attachment }]
      while (data.blocks[index + 1]?.kind === 'image') {
        const next = data.blocks[++index]!
        if (next.kind === 'image') images.push({ attachment: next.attachment })
      }
      response.push(<SessionImageGallery key={first} images={images} renderMessageImages={renderMessageImages}
        renderFactorySlot={renderFactorySlot} loadImage={loadImage}
        fallback={<span className="dsh-output-stopped">{outputText('imagesUnavailable')}</span>} />)
    } else {
      response.push(<JsonBlock key={index} label={t('message.unknownBlock')} payload={block.block}
        truncatedLabel={total => t('json.truncated', { total })} />)
    }
  }
  const hasReasoning = data.blocks.some(block => block.kind === 'reasoning' && block.text.trim())
  const hasResponse = data.blocks.some(block => block.kind === 'text' ? block.text.trim()
    : block.kind !== 'reasoning' && block.kind !== 'tool-call')
  // Tag the final answer so the Turn seat can fold the earlier replies independently.
  const conclusion = concise && data.status === 'settled' && response.length > 0 && finalAnswer
  // Keep an ongoing reply visible until it becomes a tool-bearing step. Preserve the last
  // partial reply after a stop, when the Turn can no longer acquire a settled answer.
  const visibleAnswer = concise && data.status === 'interrupted' && finalAnswer && response.length > 0
  // Exactly one interruption notice. The fold row owns it only when the reasoning itself was the
  // last real block of an interrupted step — the same phase test as `reasoningActive`, not "no answer
  // text yet": a step that stopped after a tool call or an empty text block has already closed its
  // reasoning. Everything else is assigned per seat responsibility, so no two seats claim it.
  const rowOwnsStop = concise && hasReasoning && data.status === 'interrupted' && reasoningLast
  const reasoningSeatOwnsStop = hasReasoning && !hasResponse
  const seatOwnsStop = !rowOwnsStop && (groupPart === undefined ? true
    : groupPart === 'reasoning' ? reasoningSeatOwnsStop : !reasoningSeatOwnsStop)
  const interrupted = !inTimeline && data.status === 'interrupted'
    && (concise ? seatOwnsStop : groupPart !== 'reasoning' || !hasResponse)
  if (!reasoning.length && !response.length && !interrupted) return null
  const checklistStep = layout === 'checklist' && (reasoning.length > 0
    || !hasReasoning && (response.length > 0 || interrupted))
  const showStopped = interrupted && (layout !== 'checklist' || !hasReasoning && !checklistStep)
  // Never claim the thinking is in progress once the block has closed; a settled row describes the
  // reasoning output, not task or tool success.
  const thinkingStatus: ThinkingStatus = rowOwnsStop ? 'interrupted'
    : reasoningActive ? 'running' : 'settled'
  const reasoningSection = reasoning.length > 0 && <section className="dsh-output-reasoning" aria-label={outputText('thinking')}>
    {!concise && <div className="dsh-output-label">{outputText('thinking')}</div>}
    <div data-reasoning-full>{reasoning}</div>
  </section>
  return <div className={`dsh-output-assistant${checklistStep ? ' dsh-output-checklist-step' : ''}`} data-output-layout={layout} data-output-part={groupPart}
    data-output-density={density} data-output-text-size={textSize}
    data-output-both={reasoning.length > 0 && response.length > 0 || undefined} data-output-running={running || undefined}
    data-output-conclusion={conclusion || undefined} data-output-visible-answer={visibleAnswer || undefined}>
    {checklistStep && <StepLabel step={data.step} status={data.status} text={outputText} />}
    {concise && reasoningSection ? <ThinkingDisclosure id={thinkingBodyId} status={thinkingStatus} text={outputText}
      open={thinkingOpen} onToggle={toggleThinking}>{reasoningSection}</ThinkingDisclosure> : reasoningSection}
    {response.length > 0 && <section className="dsh-output-answer" aria-label={outputText('answer')}>
      <div className="dsh-output-label dsh-output-answer-label">{outputText('answer')}</div>
      {response}
    </section>}
    {showStopped && <span className="dsh-output-stopped">{outputText('stopped')}</span>}
  </div>
})
