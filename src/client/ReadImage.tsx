import { useId, useMemo } from 'react'
import type { ReactNode } from 'react'
import { IconBrowseOutlineRegular, IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { isAbsoluteWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import { NS } from './locales.ts'
import { imageCountLabel, readImageAttachments } from './read-image.ts'
import type { ToolViewOwner } from './websearch.ts'

type Props = ToolViewOwner & PropsLocale<typeof NS> & { renderFactorySlot?: unknown }
type Gallery = (name: 'conversation.images.content', props: {
  images: readonly { attachment: ReturnType<typeof readImageAttachments>[number] }[]
  loadImage: NonNullable<Props['loadImage']>
  align: 'start'
}, opts: { fallback: ReactNode }) => ReactNode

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

/** Let the host load and open the recorded attachment. Only the process row belongs here. */
export function ReadImageRow({ phase, block, loadImage, openFile, inspect, useDisclosure, renderFactorySlot, t }: Props) {
  const { expanded, toggle } = useDisclosure()
  const bodyId = useId()
  const settled = phase === 'result'
  const meta = block.meta as { path?: unknown; stopped?: unknown } | undefined
  const stopped = settled && block.error?.code === 'interrupted'
  const failed = settled && (block.isError === true || meta?.stopped === true)
  const attachments = useMemo(() => settled && !failed && !stopped ? readImageAttachments(block) : [], [block, settled, failed, stopped])
  const images = useMemo(() => attachments.map(attachment => ({ attachment })), [attachments])
  const recordedPath = settled && typeof meta?.path === 'string' && isAbsoluteWorkspacePath(meta.path) ? meta.path : undefined
  const path = recordedPath ?? filePath(settled ? block.call?.argsRaw : block.argsRaw)
  const name = path?.split(/[\\/]/u).at(-1) || attachments[0]?.name
  const label = attachments.length > 0 ? t('imageViewed').replace('{images}', () => imageCountLabel(attachments.length, t))
    : t(stopped ? 'imageStopped' : failed ? 'imageFailed' : settled ? 'imageNoPreview'
      : phase === 'preparing' ? 'imagePreparing' : 'imageRunning')
  const detail = settled ? resultText(block.content, attachments.length > 0) || block.error?.reason : undefined
  const source = settled && !failed && !stopped && path && openFile
    && (block.parentCallId === undefined || isAbsoluteWorkspacePath(path)) ? { path, openFile } : undefined
  const hasDetails = !!(attachments.length || detail || source || settled && inspect)
  const summary = <>
    <IconBrowseOutlineRegular size={14} aria-hidden="true" />
    <span>{label}</span>
    {name && <span className="dsh-output-image-name" title={name}>{name}</span>}
  </>
  const unavailable = <span className="dsh-output-image-detail">{t('imagesUnavailable')}</span>

  return <div className="dsh-output-image-read" data-tool="read_image" data-state={stopped ? 'stopped' : failed ? 'error'
    : settled ? 'ok' : phase === 'preparing' ? 'preparing' : 'running'}>
    {hasDetails ? <button className="dsh-output-image-caption" type="button" aria-controls={bodyId}
      aria-expanded={expanded} onClick={toggle}>
      {summary}<IconChevronDownOutlineRegular size={12} aria-hidden="true" />
    </button> : <div className="dsh-output-image-caption">{summary}</div>}
    {hasDetails && <div id={bodyId} className="dsh-output-image-body" hidden={!expanded}>
      {expanded && <>
        {images.length > 0 && <div className="dsh-output-image-gallery">
          {typeof renderFactorySlot === 'function' && typeof loadImage === 'function'
            ? (renderFactorySlot as Gallery)('conversation.images.content', { images, loadImage, align: 'start' }, { fallback: unavailable })
            : unavailable}
        </div>}
        {detail && <div className="dsh-output-image-detail">{detail}</div>}
        {(source || inspect) && <div className="dsh-output-image-actions">
          {source && <button type="button" title={source.path} onClick={() => source.openFile(source.path)}>{t('imageOpenFile')}</button>}
          {inspect && <button type="button" onClick={inspect}>{t('imageInspect')}</button>}
        </div>}
      </>}
    </div>}
  </div>
}
