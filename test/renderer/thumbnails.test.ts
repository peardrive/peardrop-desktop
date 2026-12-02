/**
 * Renderer thumbnail cache: bounded by entry count and approximate byte size,
 * so a long session over a big folder cannot keep every preview alive.
 */
import { afterEach, expect, test, vi } from 'vitest'
import type { PeardropApi, ThumbnailResult, ThumbnailSize } from '../../src/shared/ipc'
import { setClient } from '../../src/renderer/services/client'

// The module reads persisted video posters at import time; Node's experimental
// localStorage warns without a backing file, so give it an in-memory one.
vi.hoisted(() => {
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key)
    }
  })
})
import {
  __testing,
  invalidateThumbnail,
  loadThumbnail,
  MAX_CACHE_CHARS,
  MAX_CACHE_ENTRIES,
  peekThumbnail
} from '../../src/renderer/lib/thumbnails'

/** Make every thumbnail a string of roughly `payload` characters. */
function fakeThumbnails(payload: number): void {
  const client = {
    files: {
      thumbnail: async (path: string, size: ThumbnailSize): Promise<ThumbnailResult> => ({
        kind: 'image',
        src: `${size}:${path}:${'x'.repeat(payload)}`
      })
    }
  } as unknown as PeardropApi
  setClient(client)
}

afterEach(() => {
  __testing.reset()
})

test('evicts the oldest entries past the entry cap', async () => {
  fakeThumbnails(8)
  const total = MAX_CACHE_ENTRIES + 20
  for (let i = 0; i < total; i++) await loadThumbnail(`/photos/${i}.jpg`, `${i}.jpg`, 'row')

  expect(__testing.stats().entries).toBe(MAX_CACHE_ENTRIES)
  expect(peekThumbnail('/photos/0.jpg', 'row')).toBeUndefined()
  expect(peekThumbnail(`/photos/${total - 1}.jpg`, 'row')).toBeDefined()
})

test('evicts by the approximate byte budget before the entry cap', async () => {
  const chunk = 1024 * 1024
  fakeThumbnails(chunk)
  const total = Math.ceil(MAX_CACHE_CHARS / chunk) + 2
  for (let i = 0; i < total; i++) await loadThumbnail(`/large/${i}.jpg`, `${i}.jpg`, 'small')

  const stats = __testing.stats()
  expect(stats.chars).toBeLessThanOrEqual(MAX_CACHE_CHARS)
  expect(stats.entries).toBeLessThan(total)
  expect(peekThumbnail('/large/0.jpg', 'small')).toBeUndefined()
  expect(peekThumbnail(`/large/${total - 1}.jpg`, 'small')).toBeDefined()
})

test('invalidation drops the cached string', async () => {
  fakeThumbnails(100)
  await loadThumbnail('/a.jpg', 'a.jpg', 'row')
  expect(__testing.stats().chars).toBeGreaterThan(0)

  invalidateThumbnail('/a.jpg', 'row')
  expect(__testing.stats().chars).toBe(0)
  expect(peekThumbnail('/a.jpg', 'row')).toBeNull()
})
