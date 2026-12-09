import { describe, expect, it } from 'vitest'
import { cleanShareName, SHARE_NAME_MAX } from './share-name'

describe('cleanShareName', () => {
  it('trims and collapses whitespace, keeps ordinary text', () => {
    expect(cleanShareName('  Trip   to\tParis \n')).toBe('Trip to Paris')
    expect(cleanShareName('Família 🍐 写真')).toBe('Família 🍐 写真')
  })

  it('returns null when nothing usable is left', () => {
    for (const raw of ['', '   ', '\u0000\u0007', '​​', null, undefined, 42 as unknown as string]) {
      expect(cleanShareName(raw)).toBeNull()
    }
  })

  it('strips control, zero-width and bidi-override characters', () => {
    expect(cleanShareName('photo‮gpj.exe')).toBe('photogpj.exe')
    expect(cleanShareName('a\u0000b\u001fc\u007fd﻿')).toBe('abcd')
    expect(cleanShareName('zero​width')).toBe('zerowidth')
  })

  it('never yields a folder name Windows cannot open', () => {
    expect(cleanShareName('CON')).toBe('_CON')
    expect(cleanShareName('nul')).toBe('_nul')
    expect(cleanShareName('COM1')).toBe('_COM1')
    expect(cleanShareName('lpt9.txt')).toBe('_lpt9.txt')
    expect(cleanShareName('Photos.')).toBe('Photos')
    expect(cleanShareName('Photos . . ')).toBe('Photos')
    expect(cleanShareName('...')).toBeNull()
    // Not device names: left alone.
    expect(cleanShareName('CONTRACTS')).toBe('CONTRACTS')
    expect(cleanShareName('com10')).toBe('com10')
    expect(cleanShareName('photos.2026')).toBe('photos.2026')
  })

  it('caps the length without splitting an emoji', () => {
    expect(Array.from(cleanShareName('a'.repeat(300))!)).toHaveLength(SHARE_NAME_MAX)
    const emojis = cleanShareName('🍐'.repeat(200))!
    expect(Array.from(emojis)).toHaveLength(SHARE_NAME_MAX)
    expect(emojis).toBe('🍐'.repeat(SHARE_NAME_MAX))
  })
})
