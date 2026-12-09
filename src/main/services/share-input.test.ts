import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildShareInput, EmptyShareError, flattenShareSources } from './share-input'

const abs = (p: string) => path.resolve('/tmp', p)

describe('flattenShareSources', () => {
  it('expands folders flat and de-duplicates names case-insensitively', () => {
    const files = flattenShareSources([
      { name: 'a.txt', path: abs('a.txt'), size: 1, type: 'file' },
      {
        name: 'dir',
        path: abs('dir'),
        size: 3,
        type: 'folder',
        fileCount: 2,
        contents: [
          { name: 'A.TXT', path: abs('dir/A.TXT'), size: 1, relativePath: 'A.TXT' },
          { name: 'b.txt', path: abs('dir/sub/b.txt'), size: 2, relativePath: 'sub/b.txt' }
        ]
      }
    ])
    expect(files.map((f) => f.name)).toEqual(['a.txt', 'A (2).TXT', 'b.txt'])
    expect(files.every((f) => f.relativePath === f.name)).toBe(true)
  })

  it('names a single folder after itself and several items "Folder"', () => {
    const one = buildShareInput([{ name: 'pics', path: abs('pics'), size: 1, type: 'folder', contents: [{ name: 'x.png', path: abs('pics/x.png'), size: 1, relativePath: 'x.png' }] }], {})
    expect(one.name).toBe('pics')
    expect(one.localPath).toBe(abs('pics'))
    const many = buildShareInput(
      [
        { name: 'a', path: abs('a'), size: 1, type: 'file' },
        { name: 'b', path: abs('b'), size: 2, type: 'file' }
      ],
      { clientJobId: 'job1' }
    )
    expect(many).toMatchObject({ name: 'Folder', totalBytes: 3, clientJobId: 'job1' })
  })

  it('uses the name typed for several items, cleaned, and leaves a single item alone', () => {
    const two = [
      { name: 'a', path: abs('a'), size: 1, type: 'file' as const },
      { name: 'b', path: abs('b'), size: 2, type: 'file' as const }
    ]
    expect(buildShareInput(two, { name: '  Holiday   2026 ' }).name).toBe('Holiday 2026')
    expect(buildShareInput(two, { name: '‮evil\u0000' }).name).toBe('evil')
    expect(buildShareInput(two, { name: '   ' }).name).toBe('Folder')
    expect(buildShareInput(two, { name: 'x'.repeat(500) }).name).toHaveLength(80)

    const long = 'y'.repeat(150) + '.mp4'
    expect(buildShareInput([{ name: long, path: abs(long), size: 1, type: 'file' }], { name: long }).name).toBe(long)
  })

  it('refuses an empty folder', () => {
    expect(() => buildShareInput([{ name: 'e', path: abs('e'), size: 0, type: 'folder', contents: [] }], {})).toThrow(EmptyShareError)
  })
})
