/**
 * Thumbnails for local files: images get a small WebP generated in memory
 * (see image-thumbnail.ts; never a file:// URL to the original), everything
 * else gets the OS-native icon.
 */
import path from 'node:path'
import { app } from 'electron'
import type { ThumbnailResult, ThumbnailSize } from '@shared/ipc'
import { createImageThumbnail, IMAGE_EXTS } from './image-thumbnail'

export async function thumbnailFor(filePath: string, size: ThumbnailSize = 'small'): Promise<ThumbnailResult> {
  try {
    if (!filePath) return { kind: 'none', src: null }
    if (IMAGE_EXTS.has(path.extname(filePath).toLowerCase())) {
      // A failed decode shows the category icon, never the full-size original.
      const src = await createImageThumbnail(filePath, size)
      return src ? { kind: 'image', src } : { kind: 'none', src: null }
    }
    const icon = await app.getFileIcon(filePath, { size: 'normal' })
    return { kind: 'icon', src: icon.toDataURL() }
  } catch {
    return { kind: 'none', src: null }
  }
}
