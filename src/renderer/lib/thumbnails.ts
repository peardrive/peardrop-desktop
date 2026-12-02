/**
 * Thumbnail service for local files, keyed by size bucket and path.
 *
 * - Images: main generates a small WebP in memory (`small` for rows, cards
 *   and the folder modal, `large` for grid tiles) and returns a data: URL.
 *   The full-size original is never loaded here. Not persisted: main's cache
 *   makes them cheap to fetch again.
 * - Videos: a poster frame is grabbed with a hidden <video> + canvas, skipping
 *   black leader frames; at most 2 decodes run at once. Posters are persisted
 *   in localStorage, so they survive restarts without re-decoding videos.
 * - Everything else: no preview (the category icon is shown) — OS shell icons
 *   are deliberately not used, they clash with the app's icon language.
 */
import type { ThumbnailSize } from '@shared/ipc'
import { api } from '../services/client'
import { isVideoFile } from './file-types'

// v6: keys became `${size}:${path}`, and only video posters are persisted.
const STORAGE_KEY = 'peardrop.thumbcache.v6'
const OLD_STORAGE_KEYS = ['peardrop.thumbcache.v5']
const MAX_PERSISTED = 150
const VIDEO_CONCURRENCY = 2
const VIDEO_TIMEOUT_MS = 25000

/**
 * Bound the cache so a long session over a big folder cannot keep every
 * preview string alive. Main's LRU makes an evicted image cheap to fetch again.
 */
export const MAX_CACHE_ENTRIES = 400
/** Approximate byte budget (strings are counted in UTF-16 code units). */
export const MAX_CACHE_CHARS = 24 * 1024 * 1024

const cache = new Map<string, string | null>()
let cacheChars = 0
const pending = new Map<string, Promise<string | null>>()
/** Keys whose value is a video poster: the only ones written to localStorage. */
const persisted = new Set<string>()
let persistTimer: ReturnType<typeof setTimeout> | null = null

const keyOf = (path: string, size: ThumbnailSize) => `${size}:${path}`

/** Insert/refresh a key (Map order is the LRU order) and enforce both caps. */
function cacheSet(key: string, value: string | null): void {
  if (cache.has(key)) {
    cacheChars -= cache.get(key)?.length ?? 0
    cache.delete(key)
  }
  cache.set(key, value)
  cacheChars += value?.length ?? 0
  while (cache.size > MAX_CACHE_ENTRIES || cacheChars > MAX_CACHE_CHARS) {
    const oldest = cache.keys().next().value as string | undefined
    if (oldest === undefined) break
    cacheChars -= cache.get(oldest)?.length ?? 0
    cache.delete(oldest)
  }
}

;(function loadPersisted() {
  try {
    for (const old of OLD_STORAGE_KEYS) localStorage.removeItem(old)
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, string>)) {
      cacheSet(k, v)
      persisted.add(k)
    }
  } catch {
    /* ignore */
  }
})()

function persistSoon() {
  if (persistTimer) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    try {
      const entries = [...cache.entries()].filter(([k, v]) => v && persisted.has(k)).slice(-MAX_PERSISTED)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)))
    } catch {
      /* quota */
    }
  }, 1000)
}

// ── video poster frames ───────────────────────────────────────────────────

const queue: Array<{ path: string; resolve: (v: string) => void; reject: (e: Error) => void }> = []
let active = 0

function pump() {
  while (active < VIDEO_CONCURRENCY && queue.length) {
    const job = queue.shift()!
    active++
    grabVideoFrame(job.path)
      .then(job.resolve, job.reject)
      .finally(() => {
        active--
        pump()
      })
  }
}

function queueVideo(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    queue.push({ path, resolve, reject })
    pump()
  })
}

function fileUrl(path: string): string {
  return (
    'file:///' +
    path
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map((seg, i) => (i === 0 && /^[a-zA-Z]:$/.test(seg) ? seg : encodeURIComponent(seg)))
      .join('/')
  )
}

function grabVideoFrame(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'auto'
    video.muted = true
    video.playsInline = true
    Object.assign(video.style, { position: 'fixed', left: '-9999px', width: '1px', height: '1px', opacity: '0' })
    let done = false
    let attempt = 0
    const cleanup = () => {
      try {
        video.removeAttribute('src')
        video.load()
      } catch {
        /* ignore */
      }
      video.remove()
    }
    const finish = (err: Error | null, url?: string) => {
      if (done) return
      done = true
      clearTimeout(timeout)
      cleanup()
      if (err) reject(err)
      else resolve(url!)
    }
    // Films open on black leader; try 10/25/45/65% and skip black grabs.
    const points = () => {
      const d = video.duration
      if (!d || !isFinite(d)) return [1, 3, 6]
      return [0.1, 0.25, 0.45, 0.65].map((f) => Math.min(Math.max(d * f, 0.5), Math.max(d - 0.2, 0.5)))
    }
    const seekNext = () => {
      const pts = points()
      while (attempt < pts.length) {
        const t = pts[attempt++]
        if (Math.abs((video.currentTime || 0) - t) < 0.05) continue
        video.currentTime = t
        return true
      }
      return false
    }
    const draw = () => {
      const size = 224
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return finish(new Error('no canvas'))
      const vw = video.videoWidth || 1
      const vh = video.videoHeight || 1
      const scale = Math.max(size / vw, size / vh)
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, size, size)
      ctx.drawImage(video, (size - vw * scale) / 2, (size - vh * scale) / 2, vw * scale, vh * scale)
      try {
        const { data } = ctx.getImageData(0, 0, size, size)
        let sum = 0
        for (let i = 0; i < data.length; i += 16) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
        if (sum / (data.length / 16) < 12 && seekNext()) return
      } catch {
        /* unreadable canvas — take what we have */
      }
      finish(null, canvas.toDataURL('image/jpeg', 0.72))
    }
    video.addEventListener('loadedmetadata', () => {
      if (!seekNext()) finish(new Error('no seek point'))
    })
    // After `seeked` the frame at currentTime is decoded once readyState reaches
    // HAVE_CURRENT_DATA, so it can be drawn straight away. (requestVideoFrameCallback
    // is not used: Chromium never fires it for a video that is off screen, which this
    // one is, so every poster used to time out and fall back to the type icon.)
    video.addEventListener('seeked', () => {
      if (video.readyState >= 2) draw()
      else video.addEventListener('loadeddata', draw, { once: true })
    })
    video.addEventListener('error', () => finish(new Error('video load error')))
    const timeout = setTimeout(() => finish(new Error('video thumb timeout')), VIDEO_TIMEOUT_MS)
    document.body.appendChild(video)
    video.src = fileUrl(path)
  })
}

// ── public API ────────────────────────────────────────────────────────────

/** Cached thumbnail (sync), `undefined` when not resolved yet. Refreshes LRU order. */
export function peekThumbnail(path: string, size: ThumbnailSize = 'small'): string | null | undefined {
  const key = keyOf(path, size)
  const value = cache.get(key)
  if (value === undefined) return undefined
  cache.delete(key)
  cache.set(key, value)
  return value
}

/** Resolve a preview URL for a local file, or null when there is none. */
export function loadThumbnail(path: string, name?: string, size: ThumbnailSize = 'small'): Promise<string | null> {
  const key = keyOf(path, size)
  const cached = peekThumbnail(path, size)
  if (cached !== undefined) return Promise.resolve(cached)
  const inflight = pending.get(key)
  if (inflight) return inflight
  const video = isVideoFile(name ?? path)
  const p = (async () => {
    let src: string | null = null
    try {
      if (video) src = await queueVideo(path)
      else {
        const res = await api().files.thumbnail(path, size)
        src = res.kind === 'image' ? res.src : null
      }
    } catch {
      src = null
    }
    // Failures are not cached across restarts: a cold-start timeout should get another try.
    cacheSet(key, src)
    pending.delete(key)
    if (src && video) {
      persisted.add(key)
      persistSoon()
    }
    return src
  })()
  pending.set(key, p)
  return p
}

/** Forget a broken preview (e.g. the image failed to decode). */
export function invalidateThumbnail(path: string, size: ThumbnailSize = 'small') {
  const key = keyOf(path, size)
  cacheSet(key, null)
  if (persisted.delete(key)) persistSoon()
}

/** For tests and diagnostics: the in-memory cache's current footprint. */
export const __testing = {
  reset(): void {
    cache.clear()
    cacheChars = 0
    pending.clear()
    persisted.clear()
  },
  stats: (): { entries: number; chars: number } => ({ entries: cache.size, chars: cacheChars })
}
