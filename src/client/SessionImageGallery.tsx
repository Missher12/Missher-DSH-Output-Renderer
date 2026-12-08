import type { ReactNode } from 'react'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { readImageAttachments } from './read-image.ts'

type ChatProps = ChatNodeViewProps<'assistant-step'>
type Images = readonly { attachment: ReturnType<typeof readImageAttachments>[number] }[]
type GalleryProps = {
  images: Images
  renderMessageImages?: ChatProps['renderMessageImages']
  loadImage?: ChatProps['loadImage']
  renderFactorySlot?: unknown
  fallback: ReactNode
}
type GalleryFactory = (name: 'conversation.images.content',
  props: { images: Images; loadImage: NonNullable<GalleryProps['loadImage']>; align: 'start' },
  options: { fallback: ReactNode }) => ReactNode

/** Reuse the session-owned gallery in both SDK generations. */
export function SessionImageGallery({ images, renderMessageImages, loadImage, renderFactorySlot, fallback }: GalleryProps) {
  if (typeof renderMessageImages === 'function') return renderMessageImages({ images, align: 'start' })
  if (typeof renderFactorySlot !== 'function' || typeof loadImage !== 'function') return fallback
  return (renderFactorySlot as GalleryFactory)('conversation.images.content', { images, loadImage, align: 'start' }, { fallback })
}
