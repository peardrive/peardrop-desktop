/**
 * In-memory image thumbnails: right size and format, cached, invalidated
 * when the file changes, null (never the original) when they cannot be made,
 * and nothing written to disk.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { __testing, createImageThumbnail, MAX_CONCURRENT, THUMBNAIL_PX } from '../../src/main/services/image-thumbnail'

let dir: string

beforeEach(() => {
  __testing.reset()
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-thumb-'))
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

/** A 2400×1600 photo-like JPEG, made with sharp. */
async function photo(name = 'photo.jpg', color = { r: 200, g: 80, b: 40 }) {
  const file = path.join(dir, name)
  await sharp({ create: { width: 2400, height: 1600, channels: 3, background: color } }).jpeg().toFile(file)
  return file
}

const decode = (dataUrl: string) => sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).metadata()

test('a large image becomes a small square WebP data URL in each bucket', async () => {
  const file = await photo()
  for (const size of ['row', 'small', 'large'] as const) {
    const url = await createImageThumbnail(file, size)
    expect(url).toMatch(/^data:image\/webp;base64,/)
    const meta = await decode(url!)
    expect(meta.format).toBe('webp')
    expect([meta.width, meta.height]).toEqual([THUMBNAIL_PX[size], THUMBNAIL_PX[size]])
  }
})

test('the same file twice returns the cached string', async () => {
  const file = await photo()
  const first = await createImageThumbnail(file, 'small')
  const second = await createImageThumbnail(file, 'small')
  expect(second).toBe(first)
  expect(__testing.cacheSize()).toBe(1)
})

test('a replaced file gets a new thumbnail', async () => {
  const file = await photo('swap.jpg', { r: 255, g: 0, b: 0 })
  const before = await createImageThumbnail(file, 'small')
  await sharp({ create: { width: 900, height: 900, channels: 3, background: { r: 0, g: 0, b: 255 } } }).jpeg().toFile(file + '.tmp')
  fs.renameSync(file + '.tmp', file)
  const later = new Date(Date.now() + 5000)
  fs.utimesSync(file, later, later)
  const after = await createImageThumbnail(file, 'small')
  expect(after).toMatch(/^data:image\/webp;base64,/)
  expect(after).not.toBe(before)
})

test('missing, corrupt, non-image and relative paths return null', async () => {
  expect(await createImageThumbnail(path.join(dir, 'gone.jpg'), 'small')).toBeNull()

  const corrupt = path.join(dir, 'broken.jpg')
  fs.writeFileSync(corrupt, Buffer.from('this is not a jpeg at all'))
  expect(await createImageThumbnail(corrupt, 'small')).toBeNull()

  const text = path.join(dir, 'notes.txt')
  fs.writeFileSync(text, 'hello')
  expect(await createImageThumbnail(text, 'small')).toBeNull()

  expect(await createImageThumbnail('relative/photo.jpg', 'small')).toBeNull()
  expect(await createImageThumbnail('', 'small')).toBeNull()
})

test('transparency survives and EXIF orientation is applied', async () => {
  const png = path.join(dir, 'alpha.png')
  await sharp({ create: { width: 800, height: 800, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toFile(png)
  const alpha = await decode((await createImageThumbnail(png, 'small'))!)
  expect(alpha.hasAlpha).toBe(true)

  // 1600×800 stored with orientation 6 (rotate 90°): upright it is 800×1600, so
  // the top half of the stored image becomes the right half of the thumbnail.
  const rotated = path.join(dir, 'rotated.jpg')
  const left = await sharp({ create: { width: 800, height: 800, channels: 3, background: { r: 255, g: 0, b: 0 } } }).png().toBuffer()
  await sharp({ create: { width: 1600, height: 800, channels: 3, background: { r: 0, g: 0, b: 255 } } })
    .composite([{ input: left, left: 0, top: 0 }])
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toFile(rotated)
  const thumb = Buffer.from((await createImageThumbnail(rotated, 'small'))!.split(',')[1], 'base64')
  const { data, info } = await sharp(thumb).raw().toBuffer({ resolveWithObject: true })
  const px = (x: number, y: number) => data[(y * info.width + x) * info.channels]
  // Upright, red is on top and blue below; the centre crop keeps the middle band.
  expect(px(96, 10)).toBeGreaterThan(200)
  expect(px(96, 180)).toBeLessThan(60)
})

test('SVGs render sharp when small and do not trip the pixel limit when large', async () => {
  for (const [w, h] of [
    [40, 30],
    [4000, 3000]
  ]) {
    const file = path.join(dir, `v${w}.svg`)
    fs.writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#c84"/></svg>`)
    for (const size of ['row', 'small', 'large'] as const) {
      const url = await createImageThumbnail(file, size)
      expect(url).toMatch(/^data:image\/webp;base64,/)
      const meta = await decode(url!)
      expect([meta.width, meta.height]).toEqual([THUMBNAIL_PX[size], THUMBNAIL_PX[size]])
    }
  }

  // A huge SVG costs seconds and hundreds of MB to render: it gets the icon.
  const huge = path.join(dir, 'huge.svg')
  const shapes = '<circle cx="5" cy="5" r="3"/>'.repeat(80_000)
  fs.writeFileSync(huge, `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">${shapes}</svg>`)
  expect(fs.statSync(huge).size).toBeGreaterThan(2 * 1024 * 1024)
  expect(await createImageThumbnail(huge, 'small')).toBeNull()
})

test('concurrent requests for one file share a job, and the queue stays capped', async () => {
  const file = await photo()
  const same = await Promise.all(Array.from({ length: 8 }, () => createImageThumbnail(file, 'small')))
  expect(new Set(same).size).toBe(1)
  expect(__testing.cacheSize()).toBe(1)

  const many = await Promise.all(Array.from({ length: 8 }, (_, i) => photo(`p${i}.jpg`, { r: i * 30, g: 10, b: 10 })))
  __testing.reset()
  const out = await Promise.all(many.map((f) => createImageThumbnail(f, 'large')))
  expect(out.every((u) => u?.startsWith('data:image/webp'))).toBe(true)
  expect(__testing.peakActive()).toBeLessThanOrEqual(MAX_CONCURRENT)
  expect(__testing.peakActive()).toBeGreaterThan(0)
})

test('nothing is written next to the source images', async () => {
  const file = await photo()
  const before = fs.readdirSync(dir).sort()
  await createImageThumbnail(file, 'small')
  await createImageThumbnail(file, 'large')
  expect(fs.readdirSync(dir).sort()).toEqual(before)
})
