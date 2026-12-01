/**
 * Small square WebP thumbnails for local images, generated with sharp and
 * kept in memory only.
 *
 * The renderer used to point <img> at the original file, so a 64 px preview
 * decoded the whole photo (~80 MB of pixels for 20 MP). This decodes it once,
 * off the JS thread, into a few KB of WebP and hands back a data: URL.
 *
 * Nothing is written to disk: the cache dies with the process and is cheap
 * to rebuild. No Electron imports, so Vitest can run this under plain Node.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { ThumbnailSize } from '@shared/ipc'

export const THUMBNAIL_PX: Record<ThumbnailSize, number> = {
  small: 192,
  large: 512
}

/** Extensions sharp is asked to decode. Anything else gets no thumbnail. */
export const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.jfif', '.gif', '.webp', '.bmp', '.svg', '.avif', '.tif', '.tiff', '.apng', '.ico'])

/** Most entries kept; insertion order doubles as LRU order. */
const MAX_ENTRIES = 400
/** sharp jobs running at once. */
export const MAX_CONCURRENT = 2
/** Refuse decompression bombs and absurd panoramas. */
const MAX_INPUT_PIXELS = 100_000_000

const cache = new Map<string, string | null>()
const inflight = new Map<string, Promise<string | null>>()

const waiting: Array<() => void> = []
let active = 0
let peakActive = 0

async function withSlot<T>(job: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve))
  active++
  peakActive = Math.max(peakActive, active)
  try {
    return await job()
  } finally {
    active--
    waiting.shift()?.()
  }
}

function remember(key: string, value: string | null): void {
  cache.delete(key)
  cache.set(key, value)
  while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value as string)
}

async function generate(filePath: string, px: number, isSvg: boolean): Promise<string | null> {
  try {
    const buffer = await sharp(filePath, {
      failOn: 'none',
      limitInputPixels: MAX_INPUT_PIXELS,
      animated: false,
      pages: 1,
      ...(isSvg ? { density: 300 } : {})
    })
      .rotate()
      .resize({ width: px, height: px, fit: 'cover', position: 'centre', withoutEnlargement: true })
      .webp({ quality: 82, alphaQuality: 90 })
      .toBuffer()
    return `data:image/webp;base64,${buffer.toString('base64')}`
  } catch {
    return null
  }
}

/**
 * Generate a square WebP thumbnail and return it as a data URL.
 * Returns null for missing, non-image, corrupt or unsupported files.
 * Never returns a file:// URL or raw file bytes.
 */
export async function createImageThumbnail(filePath: string, size: ThumbnailSize): Promise<string | null> {
  try {
    if (!filePath || !path.isAbsolute(filePath)) return null
    const ext = path.extname(filePath).toLowerCase()
    if (!IMAGE_EXTS.has(ext)) return null
    const px = THUMBNAIL_PX[size]
    if (!px) return null

    const st = await fs.stat(filePath)
    if (!st.isFile()) return null

    // A replaced file has a new mtime or size, so it never matches an old entry.
    const key = `${size}|${path.normalize(filePath)}|${st.mtimeMs}|${st.size}`
    if (cache.has(key)) {
      const hit = cache.get(key) as string | null
      remember(key, hit)
      return hit
    }

    const running = inflight.get(key)
    if (running) return running

    const job = withSlot(() => generate(filePath, px, ext === '.svg'))
      .then((src) => {
        remember(key, src)
        return src
      })
      .finally(() => inflight.delete(key))
    inflight.set(key, job)
    return await job
  } catch {
    return null
  }
}

/** For tests: drop the cache and read the busiest the queue has been. */
export const __testing = {
  reset(): void {
    cache.clear()
    inflight.clear()
    peakActive = 0
  },
  peakActive: (): number => peakActive,
  cacheSize: (): number => cache.size
}
