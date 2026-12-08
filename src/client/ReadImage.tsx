import { useId, useMemo, useState } from 'react'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { isAbsoluteWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import { NS, type Translate } from './locales.ts'
import { TimelineBody, TimelineChevron } from './TimelineDisclosure.tsx'
import { SessionImageGallery } from './SessionImageGallery.tsx'
import { imageCountLabel, readImageAttachments } from './read-image.ts'
import type { OutputInjected } from './Assistant.tsx'
import type { ToolViewOwner } from './websearch.ts'

type Props = ToolViewOwner & PropsLocale<typeof NS> & InjectFace<Pick<OutputInjected, 'hooks'>> & { renderFactorySlot?: unknown }

// The transport envelope repeats facts already displayed by the gallery.
const IMAGE_ENVELOPE = /^<path>[^\n]*<\/path>\n<type>image<\/type>\n<content>\n[\s\S]*\n<\/content>$/u

function resultText(content: readonly unknown[] | undefined, hasImages: boolean): string {
  const lines: string[] = []
  for (const part of content ?? []) {
    if (typeof part !== 'object' || part === null || !('type' in part) || part.type !== 'text'
      || !('text' in part) || typeof part.text !== 'string') continue
    if (hasImages && IMAGE_ENVELOPE.test(part.text)) continue
    lines.push(part.text)
  }
  return lines.join('\n').trim()
}

function filePath(argsRaw: string | undefined): string | undefined {
  if (!argsRaw) return
  try {
    const args = JSON.parse(argsRaw) as { file_path?: unknown } | null
    if (typeof args?.file_path === 'string') return args.file_path
  } catch (_error) { /* An argument can still be incomplete while streaming. */ }
}

function ImageIcon() {
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor"
    strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
    <circle cx="5.5" cy="6" r="1" />
    <path d="m2 11 3-2.5 2 1.5 3-3 4 4" />
  </svg>
}

type ImageProps = Omit<ToolViewOwner, 'useDisclosure'> & {
  t: Translate
  renderFactorySlot?: unknown
  renderMessageImages?: ChatNodeViewProps<'assistant-step'>['renderMessageImages']
  nativeDisclosure?: ReturnType<ToolViewOwner['useDisclosure']>
  cardMode?: 'expanded' | 'compact'
}

export function ReadImageRow({ useDisclosure, useOutputPreferences, ...props }: Props) {
  const concise = useOutputPreferences(state => state.value.layout === 'cards')
  const nativeDisclosure = useDisclosure()
  return <ImageActivity {...props} nativeDisclosure={concise ? undefined : nativeDisclosure} />
}

/** Use the session-authorized gallery and keep the local expand choice with the call. */
export function ImageActivity({ phase, block, loadImage, openFile, inspect, nativeDisclosure,
  renderFactorySlot, renderMessageImages, t, cardMode }: ImageProps) {
  const bodyId = useId()
  const [chosen, setChosen] = useState<boolean>()
  const timeline = nativeDisclosure === undefined
  const settled = phase === 'result'
  const meta = block.meta as { path?: unknown; stopped?: unknown } | undefined
  const stopped = settled && (block.error?.code === 'interrupted' || meta?.stopped === true)
  const failed = settled && block.isError === true
  const attachments = useMemo(() => settled ? readImageAttachments(block) : [], [block, settled])
  const mediaCard = timeline && cardMode !== undefined && (!settled || attachments.length > 0)
  const compactImage = mediaCard && cardMode === 'compact'
  const expanded = nativeDisclosure?.expanded ?? chosen ?? attachments.length > 0
  const toggle = nativeDisclosure?.toggle ?? (() => setChosen(!expanded))
  const recordedPath = settled && typeof meta?.path === 'string' && isAbsoluteWorkspacePath(meta.path) ? meta.path : undefined
  const path = recordedPath ?? filePath(settled ? block.call?.argsRaw : block.argsRaw)
  const name = attachments.map(attachment => attachment.name).filter(Boolean).join(' · ') || path?.split(/[\\/]/u).at(-1)
  const label = attachments.length > 0 ? t('imageViewed').replace('{images}', () => imageCountLabel(attachments.length, t))
    : t(stopped ? 'imageStopped' : failed ? 'imageFailed' : settled ? 'imageNoPreview'
      : phase === 'preparing' ? 'imagePreparing' : 'imageRunning')
  const detail = settled ? resultText(block.content, attachments.length > 0) || block.error?.reason : undefined
  const source = !timeline && settled && !failed && !stopped && path && openFile
    && (block.parentCallId === undefined || isAbsoluteWorkspacePath(path)) ? { path, openFile } : undefined
  const hasDetails = !!(attachments.length || detail || source || !timeline && settled && inspect)
  const summary = <>
    <ImageIcon />
    <span>{label}</span>
    {!timeline && name && <span className="dsh-output-image-name" title={name}>{name}</span>}
  </>
  const content = <div className="dsh-output-image-body">
    {attachments.length > 0 && <div className="dsh-output-image-gallery"
      data-output-media-preview={mediaCard || undefined} data-output-compact-preview={compactImage || undefined}>
      <SessionImageGallery images={attachments.map(attachment => ({ attachment }))} loadImage={loadImage} renderFactorySlot={renderFactorySlot}
        renderMessageImages={renderMessageImages} fallback={<span className="dsh-output-image-detail">{t('imagesUnavailable')}</span>} />
    </div>}
    {detail && <div className="dsh-output-image-detail">{detail}</div>}
    {!timeline && (source || inspect) && <div className="dsh-output-image-actions">
      {source && <button type="button" title={source.path} onClick={() => source.openFile(source.path)}>{t('imageOpenFile')}</button>}
      {inspect && <button type="button" onClick={inspect}>{t('imageInspect')}</button>}
    </div>}
  </div>
  return <div className="dsh-output-image-read" data-output-timeline-image={timeline || undefined} data-tool="read_image"
    data-output-media-card={mediaCard || undefined} data-output-media-compact={compactImage || undefined}
    data-state={stopped ? 'stopped' : failed ? 'error' : settled ? 'ok' : phase === 'preparing' ? 'preparing' : 'running'}>
    {hasDetails ? <button className="dsh-output-image-caption" type="button" title={name} aria-controls={bodyId}
      aria-expanded={expanded} onClick={toggle}>
      {summary}<TimelineChevron />
    </button> : <div className="dsh-output-image-caption" title={name}>{summary}</div>}
    {hasDetails && (timeline
      ? <TimelineBody id={bodyId} open={expanded}>{content}</TimelineBody>
      : <div id={bodyId} hidden={!expanded}>{expanded && content}</div>)}
  </div>
}
