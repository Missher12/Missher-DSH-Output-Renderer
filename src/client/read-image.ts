import type { AssistantBlock } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { Translate } from './locales.ts'

type Attachment = Extract<AssistantBlock, { kind: 'image' }>['attachment']

function isAttachment(value: unknown): value is Attachment {
  if (typeof value !== 'object' || value === null) return false
  const { attachmentId, mediaType, width, height, bytes, name } = value as Partial<Attachment>
  return typeof attachmentId === 'string' && !!attachmentId
    && (mediaType === 'image/png' || mediaType === 'image/jpeg' || mediaType === 'image/webp' || mediaType === 'image/gif')
    && [width, height, bytes].every(size => typeof size === 'number' && Number.isInteger(size) && size > 0)
    && (name === undefined || typeof name === 'string')
}

/** Read only committed image blocks. Arguments and presentation metadata carry no image bytes. */
export function readImageAttachments(result: { isError?: boolean; error?: { code?: string };
  meta?: unknown; content?: readonly unknown[] }): Attachment[] {
  const meta = result.meta as { stopped?: unknown } | undefined
  if (result.isError || result.error?.code === 'interrupted' || meta?.stopped === true || !Array.isArray(result.content)) return []
  const attachments: Attachment[] = []
  for (const part of result.content as readonly unknown[]) {
    if (typeof part !== 'object' || part === null || !('type' in part) || part.type !== 'image' || !('attachment' in part)) continue
    if (isAttachment(part.attachment)) attachments.push(part.attachment)
  }
  return attachments
}

export function imageCountLabel(count: number, t: Translate): string {
  return t(count === 1 ? 'imageCountOne' : 'imageCount').replace('{count}', String(count))
}
