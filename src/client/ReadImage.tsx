import { useId, useMemo, useState } from 'react'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { isAbsoluteWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import { NS, type Translate } from './locales.ts'
import { TimelineBody, TimelineChevron } from './TimelineDisclosure.tsx'
import { SessionImageGallery } from './SessionImageGallery.tsx'
import { imageCountLabel, imageResultText, readImageAttachments, type Attachment } from './read-image.ts'
import type { OutputInjected } from './Assistant.tsx'
import type { ToolViewOwner } from './websearch.ts'

type Props = ToolViewOwner & PropsLocale<typeof NS> & InjectFace<Pick<OutputInjected, 'hooks'>> & { renderFactorySlot?: unknown }

function filePath(argsRaw: string | undefined): string | undefined {
  if (!argsRaw) return
  try {
    const args = JSON.parse(argsRaw) as { file_path?: unknown } | null
    if (typeof args?.file_path === 'string') return args.file_path
  } catch (_error) { /* An argument can still be incomplete while streaming. */ }
}

function ImageIcon({ stacked }: { stacked: boolean }) {
  if (stacked) return <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor"
    strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 4 .4-1.3a1.6 1.6 0 0 1 1.9-1.2l6 1.5a1.6 1.6 0 0 1 1.2 1.9l-1.2 5a1.6 1.6 0 0 1-1.2 1.2" />
    <g transform="rotate(-10 6.5 9)">
      <rect x="1.5" y="5" width="10" height="8.5" rx="1.75" />
      <circle cx="4.5" cy="8" r=".55" />
      <path d="m2 12 2-1.7 1.6 1.2 2.7-2.6 3 3" />
    </g>
  </svg>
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
  strip?: Attachment[]
  cardMode?: 'expanded' | 'compact'
}

export function ReadImageRow({ useDisclosure, useOutputPreferences, ...props }: Props) {
  const concise = useOutputPreferences(state => state.value.layout === 'cards')
  const nativeDisclosure = useDisclosure()
  return <ImageActivity {...props} nativeDisclosure={concise ? undefined : nativeDisclosure} />
}

/** Use the session-authorized gallery and keep the local expand choice with the call. */
export function ImageActivity({ phase, block, loadImage, openFile, inspect, nativeDisclosure,
  renderFactorySlot, renderMessageImages, t, cardMode, strip }: ImageProps) {
  const bodyId = useId()
  const [chosen, setChosen] = useState<boolean>()
  const timeline = nativeDisclosure === undefined
  const settled = phase === 'result'
  const meta = block.meta as { path?: unknown; stopped?: unknown } | undefined
  const stopped = settled && (block.error?.code === 'interrupted' || meta?.stopped === true)
  const failed = settled && block.isError === true
  const attachments = useMemo(() => strip ?? (settled ? readImageAttachments(block) : []), [block, settled, strip])
  const mediaCard = !strip && timeline && cardMode !== undefined && (!settled || attachments.length > 0)
  const compactImage = mediaCard && cardMode === 'compact'
  const expanded = nativeDisclosure?.expanded ?? chosen ?? attachments.length > 0
  const toggle = nativeDisclosure?.toggle ?? (() => setChosen(!expanded))
  const recordedPath = settled && typeof meta?.path === 'string' && isAbsoluteWorkspacePath(meta.path) ? meta.path : undefined
  const path = recordedPath ?? filePath(settled ? block.call?.argsRaw : block.argsRaw)
  const name = attachments.map(attachment => attachment.name).filter(Boolean).join(' · ') || path?.split(/[\\/]/u).at(-1)
  const label = attachments.length > 0 ? t('imageViewed').replace('{images}', () => imageCountLabel(attachments.length, t))
    : t(stopped ? 'imageStopped' : failed ? 'imageFailed' : settled ? 'imageNoPreview'
      : phase === 'preparing' ? 'imagePreparing' : 'imageRunning')
  const detail = settled ? imageResultText(block.content, attachments.length > 0) || block.error?.reason : undefined
  const source = !timeline && settled && !failed && !stopped && path && openFile
    && (block.parentCallId === undefined || isAbsoluteWorkspacePath(path)) ? { path, openFile } : undefined
  const hasDetails = !!(attachments.length || detail || source || !timeline && settled && inspect)
  const summary = <>
    <ImageIcon stacked={!!strip} />
    <span>{label}</span>
    {!timeline && name && <span className="dsh-output-image-name" title={name}>{name}</span>}
  </>
  const gallery = { loadImage, renderFactorySlot, renderMessageImages,
    fallback: <span className="dsh-output-image-detail">{t('imagesUnavailable')}</span> }
  const content = <div className="dsh-output-image-body">
    {attachments.length > 0 && <div className="dsh-output-image-gallery"
      data-output-media-preview={mediaCard || undefined} data-output-compact-preview={compactImage || undefined}>
      {strip ? strip.map((attachment, index) =>
        <div className="dsh-output-image-thumb" key={attachment.attachmentId + ':' + index}
          style={{ aspectRatio: Math.max(0.6, Math.min(1.55, attachment.width / attachment.height)) }}>
          <SessionImageGallery {...gallery} images={[{ attachment }]} />
        </div>)
        : <SessionImageGallery {...gallery} images={attachments.map(attachment => ({ attachment }))} />}
    </div>}
    {detail && <div className="dsh-output-image-detail">{detail}</div>}
    {!timeline && (source || inspect) && <div className="dsh-output-image-actions">
      {source && <button type="button" title={source.path} onClick={() => source.openFile(source.path)}>{t('imageOpenFile')}</button>}
      {inspect && <button type="button" onClick={inspect}>{t('imageInspect')}</button>}
    </div>}
  </div>
  return <div className="dsh-output-image-read" data-output-timeline-image={timeline || undefined} data-tool="read_image"
    data-output-image-strip={strip ? strip.length : undefined}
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
