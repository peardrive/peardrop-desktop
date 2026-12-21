/**
 * User preferences, persisted as ~/.peardrop/preferences.json.
 *
 * The main process owns the file; the renderer reads and patches it over IPC.
 * `sanitizePreferences` is the only way data from disk (or the renderer)
 * becomes a Preferences object, so a hand-edited or older file can never
 * put the app into an invalid state.
 */

import { UI_SCALE_DEFAULT_STEP, UI_SCALE_MAX_STEP } from './ui-scale'

/** Every theme, in picker order (palettes live in renderer/theme/themes.ts). */
export const THEME_IDS = ['void', 'pear', 'ocean', 'paper', 'ember', 'forest', 'lavender', 'rose', 'slate', 'cream', 'synth'] as const
export type ThemeId = (typeof THEME_IDS)[number]
/** 'system' follows the OS appearance (Pear dark ⇄ Paper). */
export type ThemePreference = ThemeId | 'system'

/** Themes with a light background (native title bar, scrollbars and `system` use this). */
export const LIGHT_THEME_IDS: readonly ThemeId[] = ['pear', 'paper', 'cream']
/** What `system` resolves to. */
export const SYSTEM_THEMES = { dark: 'void', light: 'paper' } as const satisfies Record<'dark' | 'light', ThemeId>

/** Ids used before the theme set grew (older preferences.json files). */
const LEGACY_THEME_IDS: Record<string, ThemeId> = { dark: 'void', light: 'paper' }

/** Light or dark appearance of a theme preference ('system' stays 'system'). */
export function themeScheme(pref: ThemePreference): 'dark' | 'light' | 'system' {
  if (pref === 'system') return 'system'
  return LIGHT_THEME_IDS.includes(pref) ? 'light' : 'dark'
}

/** list = compact rows · expanded = two columns of wide cards · grid = thumbnail tiles. */
export type ListViewMode = 'list' | 'expanded' | 'grid'
/** Tile width in the grid layout. */
export type TileSize = 'small' | 'medium' | 'large'
/** Layout ids from before the three-layout design (older preferences.json files). */
const LEGACY_VIEW_IDS: Record<string, ListViewMode> = { table: 'list' }
/**
 * The four named sizes of the 2026-11-14 test build (Small / Default / Large / Larger, at 90%,
 * 100%, 110% and 125%), as steps of the slider at the same zoom. "default" was never a choice,
 * so it becomes today's default rather than 100%.
 */
const LEGACY_UI_SCALES: Record<string, number> = { small: 0, default: UI_SCALE_DEFAULT_STEP, large: 4, xlarge: 7 }
export type SortField = 'recent' | 'status' | 'size' | 'name' | 'peers' | 'filetype'
export type SortDirection = 'asc' | 'desc'

export interface Preferences {
  version: 1
  appearance: {
    theme: ThemePreference
    /** Interface size step, 0–20 (see shared/ui-scale.ts). */
    uiScale: number
  }
  network: {
    /** Custom DHT bootstrap address(es), "host:port[, host:port]". Empty = public DHT. */
    bootstrap: string
  }
  list: {
    view: ListViewMode
    tileSize: TileSize
    sortField: SortField
    sortDirection: SortDirection
  }
  diagnostics: {
    /** Mirror verbose logs to the console (the log file always records). */
    debug: boolean
  }
  layout: {
    /** The user folded the sidebar to icons (it also folds by itself on narrow windows). */
    sidebarCollapsed: boolean
    /** The network panel at the bottom of the sidebar shows peers and speeds. */
    networkDetails: boolean
    /** Width of the open sidebar in px (dragged with the divider at its right edge). */
    sidebarWidth: number
  }
  transfers: {
    /**
     * What "Pause all transfers" paused, so "Resume all transfers" brings back exactly that, also
     * after a restart. `download`: a download that was still in progress (Resume continues it into
     * the same files); otherwise a share or a finished download (Resume seeds it again). Empty =
     * nothing paused.
     */
    pausedAll: PausedTransfer[]
  }
  background: {
    /** Closing the window keeps PearDrop running in the tray / menu bar. */
    closeToTray: boolean
    /** Start PearDrop (hidden in the tray) when the user signs in. */
    openAtLogin: boolean
    /** The one-time "still running in the tray" notice was shown. */
    trayNoticeShown: boolean
  }
}

export interface PausedTransfer {
  id: string
  download: boolean
}

/** Keeps the saved list sane: ids as strings, no repeats, at most this many. */
const PAUSED_ALL_MAX = 5000

function pausedList(value: unknown): PausedTransfer[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const out: PausedTransfer[] = []
  for (const v of value) {
    const id = v && typeof v === 'object' ? (v as { id?: unknown }).id : undefined
    if (typeof id !== 'string' || !id || seen.has(id)) continue
    seen.add(id)
    out.push({ id, download: (v as { download?: unknown }).download === true })
    if (out.length >= PAUSED_ALL_MAX) break
  }
  return out
}

export const DEFAULT_PREFERENCES: Preferences = {
  version: 1,
  appearance: { theme: 'void', uiScale: UI_SCALE_DEFAULT_STEP },
  network: { bootstrap: '' },
  list: { view: 'list', tileSize: 'medium', sortField: 'recent', sortDirection: 'desc' },
  diagnostics: { debug: false },
  layout: { sidebarCollapsed: false, networkDetails: false, sidebarWidth: 236 },
  transfers: { pausedAll: [] },
  background: { closeToTray: true, openAtLogin: false, trayNoticeShown: false }
}

/** Deep-partial patch accepted by `settings.update`. */
export type PreferencesPatch = {
  [K in keyof Preferences]?: Preferences[K] extends object ? Partial<Preferences[K]> : Preferences[K]
}

const bool = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback)

/**
 * Open sidebar width range in px. 236 is Pearkit's Sidebar width; 232 is the narrowest where the
 * Send and Receive buttons fit side by side with their labels. Narrower than that, the sidebar folds.
 */
export const SIDEBAR_WIDTH = { min: 232, default: 236, max: 320 } as const

const num = (value: unknown, fallback: number, min: number, max: number, round = false): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const n = Math.min(max, Math.max(min, value))
  return round ? Math.round(n) : n
}

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback

/** Coerce anything (old file, partial patch result) into valid Preferences. */
export function sanitizePreferences(input: unknown): Preferences {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, any>
  const d = DEFAULT_PREFERENCES
  return {
    version: 1,
    appearance: {
      theme: pick(LEGACY_THEME_IDS[src.appearance?.theme] ?? src.appearance?.theme, [...THEME_IDS, 'system'] as const, d.appearance.theme),
      uiScale: num(LEGACY_UI_SCALES[src.appearance?.uiScale] ?? src.appearance?.uiScale, d.appearance.uiScale, 0, UI_SCALE_MAX_STEP, true)
    },
    network: {
      bootstrap: typeof src.network?.bootstrap === 'string' ? src.network.bootstrap.trim() : d.network.bootstrap
    },
    list: {
      view: pick(LEGACY_VIEW_IDS[src.list?.view] ?? src.list?.view, ['list', 'expanded', 'grid'] as const, d.list.view),
      tileSize: pick(src.list?.tileSize, ['small', 'medium', 'large'] as const, d.list.tileSize),
      sortField: pick(src.list?.sortField, ['recent', 'status', 'size', 'name', 'peers', 'filetype'] as const, d.list.sortField),
      sortDirection: pick(src.list?.sortDirection, ['asc', 'desc'] as const, d.list.sortDirection)
    },
    diagnostics: {
      debug: bool(src.diagnostics?.debug, d.diagnostics.debug)
    },
    layout: {
      sidebarCollapsed: bool(src.layout?.sidebarCollapsed, d.layout.sidebarCollapsed),
      networkDetails: bool(src.layout?.networkDetails, d.layout.networkDetails),
      sidebarWidth: num(src.layout?.sidebarWidth, d.layout.sidebarWidth, SIDEBAR_WIDTH.min, SIDEBAR_WIDTH.max, true)
    },
    transfers: {
      pausedAll: pausedList(src.transfers?.pausedAll)
    },
    background: {
      closeToTray: bool(src.background?.closeToTray, d.background.closeToTray),
      openAtLogin: bool(src.background?.openAtLogin, d.background.openAtLogin),
      trayNoticeShown: bool(src.background?.trayNoticeShown, d.background.trayNoticeShown)
    }
  }
}

/** Apply a patch section-by-section, then sanitize. */
export function mergePreferences(current: Preferences, patch: PreferencesPatch): Preferences {
  const next: Record<string, unknown> = { ...current }
  for (const [section, value] of Object.entries(patch)) {
    const base = (current as unknown as Record<string, unknown>)[section]
    next[section] = value && typeof value === 'object' && base && typeof base === 'object'
      ? { ...(base as object), ...(value as object) }
      : value
  }
  return sanitizePreferences(next)
}
