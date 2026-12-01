import { useCallback, useEffect, useState } from 'react'
import type { ThumbnailSize } from '@shared/ipc'
import { invalidateThumbnail, loadThumbnail, peekThumbnail } from '../lib/thumbnails'

/**
 * Preview URL for a local file (image thumbnail or video poster), or null.
 *
 * Lazy: nothing is requested until the element given to `ref` enters the
 * viewport, so opening a folder of 500 photos does not start 500 jobs. A
 * row already in the cache renders at once without waiting.
 *
 * `root: null` also covers the folder modal: a row clipped by the modal's
 * own scroll body does not count as visible. No preload margin on purpose.
 *
 * @example
 *   const { src, onError, ref } = useThumbnail(file.path, file.name, 'small')
 *   <div ref={ref}>{src && <img src={src} onError={onError} />}</div>
 */
export function useThumbnail(
  path: string | null | undefined,
  name?: string,
  size: ThumbnailSize = 'small'
): {
  src: string | null
  onError: () => void
  /** Attach to the row or thumbnail container. */
  ref: (node: HTMLElement | null) => void
} {
  const [src, setSrc] = useState<string | null>(() => (path ? peekThumbnail(path, size) ?? null : null))
  const [node, setNode] = useState<HTMLElement | null>(null)
  const ref = useCallback((el: HTMLElement | null) => setNode(el), [])

  // Visibility is remembered per path+size, so a new path starts unseen.
  const key = path ? `${size}:${path}` : null
  const [seenKey, setSeenKey] = useState<string | null>(null)
  const visible = key !== null && seenKey === key

  useEffect(() => {
    if (!path || !node || !key || visible) return
    // Cached: the load effect shows it; nothing to wait for.
    if (peekThumbnail(path, size) !== undefined) return
    if (typeof IntersectionObserver === 'undefined') {
      setSeenKey(key)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        setSeenKey(key)
        observer.disconnect()
      },
      { root: null, threshold: 0.01 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [path, size, node, key, visible])

  useEffect(() => {
    if (!path) {
      setSrc(null)
      return
    }
    const cached = peekThumbnail(path, size)
    if (cached !== undefined) {
      setSrc(cached)
      return
    }
    setSrc(null)
    if (!visible) return
    let alive = true
    void loadThumbnail(path, name, size).then((s) => {
      if (alive) setSrc(s)
    })
    return () => {
      alive = false
    }
  }, [path, name, size, visible])

  return {
    src,
    ref,
    onError: () => {
      if (path) invalidateThumbnail(path, size)
      setSrc(null)
    }
  }
}
