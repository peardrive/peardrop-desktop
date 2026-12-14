/**
 * The name a user types for a multi-item share. It travels to the receiver
 * (link preview, their list, their download folder), so it is cleaned here
 * on the sending side; the receiver still runs sanitizeFolderName on it.
 */

/** Longest name kept; the rest is cut. Fits a folder name on every OS. */
export const SHARE_NAME_MAX = 80

/** Name used when the user leaves the field empty. */
export const DEFAULT_GROUP_NAME = 'Folder'

/**
 * Control characters removed, whitespace runs collapsed, trimmed, capped
 * at SHARE_NAME_MAX. Returns null when nothing usable is left.
 */
export function cleanShareName(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null
  const cleaned = raw
    // Whitespace first, so a tab or newline becomes a space, not nothing.
    .replace(/\s+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
  if (!cleaned) return null
  // Cut by code point so an emoji is never split in half.
  const cut = Array.from(cleaned).slice(0, SHARE_NAME_MAX).join('')
  return windowsSafe(cut) || null
}

/** CON, NUL, COM1, LPT¹ … with or without an extension. */
const WINDOWS_DEVICE = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i

/**
 * The name becomes a folder on the receiver's disk. Windows creates a folder
 * called "CON" or "Photos." but Explorer cannot open or delete it, so:
 * trailing dots and spaces are dropped, and device names get a "_" prefix.
 */
function windowsSafe(name: string): string {
  const trimmed = name.replace(/[. ]+$/, '').trim()
  return WINDOWS_DEVICE.test(trimmed) ? `_${trimmed}` : trimmed
}
