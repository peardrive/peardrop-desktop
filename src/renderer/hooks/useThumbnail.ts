import { useCallback, useEffect, useState } from 'react'
import type { ThumbnailSize } from '@shared/ipc'
import { invalidateThumbnail, loadThumbnail, peekThumbnail } from '../lib/thumbnails'

/**
 * One observer for every row: 500 rows used to mean 500 IntersectionObservers.
 * Entries are reported both on enter and on exit, which drives unloading.
 */
type VisibilityCallback = (visible: boolean) => void
const callbacks = new WeakMap<Element, VisibilityCallback>()
let observer: IntersectionObserver | null = null

function sharedObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) callbacks.get(entry.target)?.(entry.isIntersecting)
    },
    // A small margin loads rows just before they enter the viewport.
    { root: null, threshold: 0.01, rootMargin: '200px 0px' }
  )
  return observer
}

/**
 * Preview URL for a local file (image thumbnail or video poster), or null.
 *
 * Lazy: nothing is requested until the element given to `ref` is near the
 * viewport, so opening a folder of 500 photos does not start 500 jobs.
 * Offscreen rows drop their `src` again, so decoded bitmaps are bounded by
 * what is visible instead of by how far the user has scrolled. The thumbnail
 * stays in the bounded renderer cache, so scrolling back is instant.
 *
 * `root: null` also covers the folder modal: a row clipped by the modal's
 * own scroll body does not count as visible.
 *
 * @example
 *   const { src, onError, ref } = useThumbnail(file.path, file.name, 'row')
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
  // null until the observer has measured the element; then true/false.
  const [visible, setVisible] = useState<boolean | null>(null)
  const ref = useCallback((el: HTMLElement | null) => setNode(el), [])

  // Keep observing for the element's lifetime: visibility both loads and unloads.
  useEffect(() => {
    if (!node || !path) return
    const obs = sharedObserver()
    if (!obs) {
      setVisible(true)
      return
    }
    callbacks.set(node, (isVisible) => {
      const hasCached = isVisible ? false : peekThumbnail(path, size) !== undefined
      setVisible((prev) => {
        if (isVisible) return prev === true ? prev : true
        // First report: an empty row has nothing to release, so keep it
        // "unmeasured" and skip a render. A cached preview must be dropped.
        if (prev === null && !hasCached) return prev
        return prev === false ? prev : false
      })
    })
    obs.observe(node)
    return () => {
      obs.unobserve(node)
      callbacks.delete(node)
    }
  }, [node, path, size])

  useEffect(() => {
    if (!path || visible === false) {
      setSrc(null)
      return
    }
    // Show a cached preview at once; wait for the observer before starting a job.
    const cached = peekThumbnail(path, size)
    if (cached !== undefined) {
      setSrc(cached)
      return
    }
    setSrc(null)
    if (visible === null) return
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
