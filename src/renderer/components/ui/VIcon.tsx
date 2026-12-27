/**
 * VIcon — the Vuesax icons used by the 2026 sidebar/header design (exported
 * from the PearDrop Figma file into assets/icons/vuesax, unmodified), plus
 * the three list-layout glyphs drawn in the same style (assets/icons/pd).
 *
 * The SVG files are applied as a CSS mask over `currentColor`, so each icon
 * keeps the exact shape from Figma but takes its colour from the text colour
 * like the rest of the UI (`text-primary`, `text-muted` …) and follows the
 * theme. `size` is the icon's design size in px.
 *
 * @example <VIcon name="directbox-send" size={20} className="text-fg" />
 */
import type { CSSProperties } from 'react'
import { cn } from '../../lib/cn'
import arrowDown from '../../assets/icons/vuesax/arrow-down.svg'
import arrowUp from '../../assets/icons/vuesax/arrow-up.svg'
import chevronDown from '../../assets/icons/vuesax/chevron-down.svg'
import directboxNotif from '../../assets/icons/vuesax/directbox-notif.svg'
import directboxReceive from '../../assets/icons/vuesax/directbox-receive.svg'
import directboxSendBold from '../../assets/icons/vuesax/directbox-send-bold.svg'
import directboxSend from '../../assets/icons/vuesax/directbox-send.svg'
import downloadSpeed from '../../assets/icons/vuesax/download-speed.svg'
import exportIcon from '../../assets/icons/vuesax/export.svg'
import filterSquare from '../../assets/icons/vuesax/filter-square.svg'
import grid1 from '../../assets/icons/vuesax/grid-1.svg'
import grid2 from '../../assets/icons/vuesax/grid-2.svg'
import grid4 from '../../assets/icons/vuesax/grid-4.svg'
import importIcon from '../../assets/icons/vuesax/import.svg'
import more2 from '../../assets/icons/vuesax/more-2.svg'
import pause from '../../assets/icons/vuesax/pause.svg'
import play from '../../assets/icons/vuesax/play.svg'
import profile2user from '../../assets/icons/vuesax/profile-2user.svg'
import rowVertical from '../../assets/icons/vuesax/row-vertical.svg'
import searchNormal from '../../assets/icons/vuesax/search-normal.svg'
import setting2 from '../../assets/icons/vuesax/setting-2.svg'
import sidebarLeft from '../../assets/icons/vuesax/sidebar-left.svg'
import sortDescending from '../../assets/icons/vuesax/sort-descending.svg'
import star from '../../assets/icons/vuesax/star.svg'
import uploadSpeed from '../../assets/icons/vuesax/upload-speed.svg'
import wifi from '../../assets/icons/vuesax/wifi.svg'
import wifiSlash from '../../assets/icons/vuesax/wifi-slash.svg'
import eyeOffSolid from '../../assets/icons/phosphor/eye-off-solid.svg'
import eyeSolid from '../../assets/icons/phosphor/eye-solid.svg'
import starSolid from '../../assets/icons/phosphor/star-solid.svg'
import viewExpanded from '../../assets/icons/pd/view-expanded.svg'
import viewGrid from '../../assets/icons/pd/view-grid.svg'
import viewList from '../../assets/icons/pd/view-list.svg'

const SOURCES = {
  'arrow-down': arrowDown,
  'arrow-up': arrowUp,
  'chevron-down': chevronDown,
  'directbox-notif': directboxNotif,
  'directbox-receive': directboxReceive,
  'directbox-send': directboxSend,
  'directbox-send-bold': directboxSendBold,
  'download-speed': downloadSpeed,
  export: exportIcon,
  /** Pearkit show / hide glyphs (the DHT address in the network details). */
  'eye-solid': eyeSolid,
  'eye-off-solid': eyeOffSolid,
  'filter-square': filterSquare,
  /** Pearkit Library icons: All Shares · Sharing now · Received · Favorites. */
  'grid-1': grid1,
  'grid-2': grid2,
  /** The sidebar open/close glyph. */
  'grid-4': grid4,
  import: importIcon,
  'more-2': more2,
  pause,
  play,
  'profile-2user': profile2user,
  'row-vertical': rowVertical,
  'search-normal': searchNormal,
  'setting-2': setting2,
  /** Pearkit SidebarToggle glyph. */
  'sidebar-left': sidebarLeft,
  'sort-descending': sortDescending,
  star,
  'star-solid': starSolid,
  'upload-speed': uploadSpeed,
  /** Pearkit's wifi-slash with the gaps closed: Pearkit has no plain Wi-Fi yet. */
  wifi,
  'wifi-slash': wifiSlash,
  /** List layouts: lines · two wide blocks · four tiles. */
  'view-list': viewList,
  'view-expanded': viewExpanded,
  'view-grid': viewGrid
} as const

export type VIconName = keyof typeof SOURCES

export interface VIconProps {
  name: VIconName
  /** Rendered size in px (square). */
  size?: number
  className?: string
  /** Accessible name; omit for decorative icons. */
  label?: string
  style?: CSSProperties
}

export function VIcon({ name, size = 20, className, label, style }: VIconProps) {
  const url = `url("${SOURCES[name]}")`
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('vicon', className)}
      style={{ width: size, height: size, WebkitMaskImage: url, maskImage: url, ...style }}
    />
  )
}
