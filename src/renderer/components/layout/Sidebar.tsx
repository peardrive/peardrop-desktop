/**
 * Sidebar — Pearkit Sidebar: open (236px default, resizable) and folded to a 76px icon rail.
 *
 *   [▣ toggle]
 *   [↑ Send] [↓ Receive]                     (Pearkit buttons; folded: arrows only, stacked)
 *   Library: All Shares · Sharing now · Received · Favorites   (Pearkit SidebarItem rows, each with a count)
 *   …
 *   [network status card]                        (NetworkPanel)
 *   [⚙ Settings]
 *
 * The user folds it with the toggle (remembered in preferences); on a
 * window narrower than SIDEBAR_FOLD_WIDTH it is always folded and the
 * toggle is hidden. Its width is dragged with the divider on its right edge
 * (Pearkit ResizeHandle): drag far left to fold, back out to unfold, ←/→ when
 * focused, double-click or Enter for 236px.
 *
 *
 * @example <Sidebar collapsed={false} canToggle />
 */
import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { SIDEBAR_WIDTH } from '@shared/preferences'
import { openSend } from '../../controllers/share'
import { useTabCounts } from '../../hooks/useDrives'
import { cn } from '../../lib/cn'
import { useSettingsStore } from '../../stores/settings-store'
import { useUiStore, type ListTab } from '../../stores/ui-store'
import { Icon, type IconName } from 'pearkit'
import { NetworkPanel } from './NetworkPanel'
import { MacWindowControls, useWindowFrame } from './WindowControls'

/** Pearkit Sidebar › Library: label, icon and how the count is shown (a quiet number, or a tinted pill). */
const LISTS: Array<{ tab: ListTab; label: string; icon: IconName; badge?: 'warning' }> = [
  { tab: 'all', label: 'All Shares', icon: 'grid-1' },
  { tab: 'shares', label: 'Sharing now', icon: 'export', badge: 'warning' },
  { tab: 'received', label: 'Received', icon: 'import' },
  { tab: 'favorites', label: 'Favorites', icon: 'star-solid' }
]

/**
 * Pearkit SidebarItem: icon, label and a trailing count. Open: a full-width row. Folded: a 34px
 * icon square, its name and count in the tooltip, and a dot in place of a tinted pill.
 */
function LibraryItem({
  collapsed,
  label,
  icon,
  count,
  badge,
  selected,
  onClick
}: {
  collapsed: boolean
  label: string
  icon: IconName
  count: number
  badge?: 'warning'
  selected: boolean
  onClick: () => void
}) {
  const pill = badge && count > 0
  const countText = count > 99 ? '99+' : String(count)
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? `${label} · ${count}` : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={selected ? 'page' : undefined}
      className={cn(
        'relative flex items-center rounded-[6px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
        collapsed ? 'h-[34px] w-[34px] justify-center' : 'w-full gap-2.5 px-2.5 py-[7px]',
        selected ? 'bg-[var(--pd-tab-active)]' : 'hover:bg-fg/5 active:bg-fg/[0.08]'
      )}
    >
      <Icon name={icon} size={16} tone={selected ? 'primary' : 'muted'} />
      {!collapsed && (
        <>
          <span className={cn('min-w-0 flex-1 truncate text-left text-[14px] leading-5 text-fg', selected ? 'font-semibold' : 'font-medium')}>
            {label}
          </span>
          {/* The pill reaches 7px past the row's edge so its number lines up with the plain counts. */}
          {pill ? (
            <span className="tabular -mr-[7px] rounded-full bg-warning/[0.14] px-[7px] py-px text-[12px] font-semibold leading-4 text-warning">{countText}</span>
          ) : (
            <span className="tabular text-[13px] font-medium leading-5 text-muted">{countText}</span>
          )}
        </>
      )}
      {collapsed && pill && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-warning" aria-hidden />}
    </button>
  )
}

export interface SidebarProps {
  collapsed: boolean
  /** False when the window is too narrow to unfold it. */
  canToggle: boolean
}

function SideButton({
  collapsed,
  label,
  onClick,
  className,
  children,
  active
}: {
  collapsed: boolean
  label: string
  onClick: () => void
  className?: string
  children: ReactNode
  active?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex w-full items-center rounded-md py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
        collapsed ? 'justify-center' : 'px-2',
        className
      )}
    >
      {children}
    </button>
  )
}

/** Pearkit Button, size lg: 36px tall, 10px corners, 14px semibold, 16px icon. */
const PK_BUTTON =
  'flex h-9 shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-[10px] text-[14px] font-semibold leading-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60'

/** Room the list keeps beside an open sidebar while it is dragged wider. */
const MIN_MAIN_WIDTH = 440

/** Folded width: Pearkit Sidebar's icon rail (fits the Mac traffic lights). */
const COLLAPSED_WIDTH = 76
/** Pearkit Sidebar: dragging this far below the minimum width folds the sidebar. */
const COLLAPSE_ON_DRAG = 60
/** Pearkit Sidebar: arrow-key resize step. */
const RESIZE_STEP = 16

const clampWidth = (w: number) =>
  Math.round(Math.max(SIDEBAR_WIDTH.min, Math.min(SIDEBAR_WIDTH.max, window.innerWidth - MIN_MAIN_WIDTH, w)))

/**
 * Pearkit ResizeHandle on the sidebar's right edge. Drag to resize (saved on release); drag far left
 * to fold, back out to unfold; ←/→ when focused; double-click or Enter for the default width (unfolds).
 */
function SidebarGutter({
  width,
  collapsed,
  onResizing,
  onDrag,
  onDone,
  onCollapse
}: {
  width: number
  collapsed: boolean
  onResizing(on: boolean): void
  onDrag(w: number): void
  onDone(w: number): void
  onCollapse(folded: boolean): void
}) {
  const [active, setActive] = useState(false)
  const drag = useRef<{ startX: number; startW: number; w: number; folded: boolean } | null>(null)

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.detail > 1) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { startX: e.clientX, startW: collapsed ? COLLAPSED_WIDTH : width, w: width, folded: collapsed }
    setActive(true)
    onResizing(true)
    document.documentElement.dataset.colDrag = ''
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    // The button came up somewhere we never heard about (focus lost, OS gesture): stop here.
    if (!(e.buttons & 1)) return end()
    const raw = d.startW + e.clientX - d.startX
    if (raw < SIDEBAR_WIDTH.min - COLLAPSE_ON_DRAG) {
      if (!d.folded) {
        d.folded = true
        onCollapse(true)
      }
      return
    }
    if (d.folded && raw >= SIDEBAR_WIDTH.min - COLLAPSE_ON_DRAG / 2) {
      d.folded = false
      onCollapse(false)
    }
    if (!d.folded) {
      d.w = clampWidth(raw)
      onDrag(d.w)
    }
  }
  const end = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    setActive(false)
    onResizing(false)
    delete document.documentElement.dataset.colDrag
    onDone(d.w)
  }
  const reset = () => {
    if (collapsed) onCollapse(false)
    onDone(SIDEBAR_WIDTH.default)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      if (collapsed) {
        if (e.key === 'ArrowRight') onCollapse(false)
        return
      }
      onDone(clampWidth(width + (e.key === 'ArrowRight' ? RESIZE_STEP : -RESIZE_STEP)))
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      reset()
    }
  }

  return (
    <div
      className="pd-gutter no-drag"
      data-active={active || undefined}
      tabIndex={0}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      aria-valuemin={SIDEBAR_WIDTH.min}
      aria-valuemax={SIDEBAR_WIDTH.max}
      aria-valuenow={collapsed ? COLLAPSED_WIDTH : width}
      title="Drag to resize · drag left to fold · double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={reset}
      onKeyDown={onKeyDown}
    />
  )
}

export function Sidebar({ collapsed, canToggle }: SidebarProps) {
  const tab = useUiStore((s) => s.tab)
  const page = useUiStore((s) => s.page)
  const setTab = useUiStore((s) => s.setTab)
  const setPage = useUiStore((s) => s.setPage)
  const openModal = useUiStore((s) => s.openModal)
  const update = useSettingsStore((s) => s.updatePreferences)
  const counts = useTabCounts()
  const frame = useWindowFrame()
  const savedWidth = useSettingsStore((s) => s.preferences.layout.sidebarWidth)
  /** Width while the divider is held (not saved until it is let go). */
  const [dragWidth, setDragWidth] = useState<number | null>(null)
  const [resizing, setResizing] = useState(false)
  const width = dragWidth ?? savedWidth
  const setCollapsed = (folded: boolean) => void update({ layout: { sidebarCollapsed: folded } })

  const showList = (t: ListTab) => {
    setTab(t)
    setPage('main')
  }

  return (
    <aside
      className={cn(
        'relative flex h-full shrink-0 flex-col justify-between gap-3 border-r border-fg/[0.06] bg-gradient-to-b from-panel to-canvas px-3',
        // Follow the pointer exactly while the divider is dragged; animate folding and unfolding (Pearkit: 160ms).
        !resizing && 'transition-[width] duration-[160ms] ease-out',
        collapsed ? 'py-3' : 'py-5'
      )}
      style={{ width: collapsed ? COLLAPSED_WIDTH : width }}
    >
      {/* Kept while folded too, so dragging it back out unfolds the sidebar. Not on a window too narrow to unfold. */}
      {canToggle && (
        <SidebarGutter
          width={width}
          collapsed={collapsed}
          onResizing={setResizing}
          onDrag={setDragWidth}
          onCollapse={setCollapsed}
          onDone={(w) => {
            void update({ layout: { sidebarWidth: w } }).finally(() => setDragWidth(null))
          }}
        />
      )}
      <div className={cn('flex min-h-0 flex-col', collapsed ? 'items-center gap-3' : 'items-end gap-4')}>
        {/* Title-bar row: window controls + sidebar toggle; the empty space drags the window. */}
        <div
          className={cn(
            'drag-region -mx-3 flex w-[calc(100%+24px)]',
            // Folded: the traffic lights keep their row (never a column), centred in the sidebar.
            collapsed ? '-mt-3 flex-col items-center gap-3 px-0 pt-3' : '-mt-5 items-center justify-between gap-2 px-3 pt-5'
          )}
        >
          {frame === 'mac' ? <MacWindowControls /> : !collapsed && <span aria-hidden />}
          {canToggle ? (
            // Pearkit SidebarToggle: IconButton xs (24px, 14px icon), the sidebar-left glyph mirrored when folded.
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="no-drag flex h-6 w-6 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-fg/[0.06] hover:text-fg active:bg-fg/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <Icon name="sidebar-left" size={14} color="currentColor" style={collapsed ? { transform: [{ scaleX: -1 }] } : undefined} />
            </button>
          ) : (
            !collapsed && <span className="h-6" aria-hidden />
          )}
        </div>

        {/* Scrolls on a short window; the title-bar row above stays put (and unclipped). */}
        <div className={cn('flex min-h-0 w-full flex-col overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', collapsed ? 'items-center gap-3' : 'items-end gap-4')}>
          {/* Pearkit Button lg: Send is primary with the glow, Receive secondary. Open: side by side with
              their labels, each at least as wide as its label so neither is ever cut off (SIDEBAR_WIDTH.min
              leaves room for both). Folded: only the arrows, one above the other. */}
          <div className={cn('flex w-full gap-2', collapsed ? 'flex-col items-center' : 'flex-row')}>
            <button
              type="button"
              onClick={openSend}
              title="Send"
              aria-label={collapsed ? 'Send' : undefined}
              className={cn(
                PK_BUTTON,
                'bg-primary text-primary-foreground shadow-[0_6px_16px_-4px_rgb(var(--pd-accent)/0.28)] hover:bg-primary/90 active:bg-primary/80',
                collapsed ? 'w-9' : 'min-w-max flex-1 whitespace-nowrap px-3'
              )}
            >
              <Icon name="arrow-up" size={16} color="currentColor" />
              {!collapsed && 'Send'}
            </button>
            <button
              type="button"
              onClick={() => openModal({ type: 'receive' })}
              title="Receive"
              aria-label={collapsed ? 'Receive' : undefined}
              className={cn(
                PK_BUTTON,
                'border border-fg/[0.08] bg-fg/[0.06] text-fg hover:bg-fg/10 active:bg-fg/[0.14]',
                collapsed ? 'w-9' : 'min-w-max flex-1 whitespace-nowrap px-3'
              )}
            >
              <Icon name="arrow-down" size={16} color="currentColor" />
              {!collapsed && 'Receive'}
            </button>
          </div>

          <nav aria-label="Library" className={cn('flex w-full flex-col gap-0.5', collapsed && 'items-center')}>
            {collapsed ? (
              <div className="my-2.5 h-px w-6 bg-fg/10" aria-hidden />
            ) : (
              <div role="heading" aria-level={2} className="w-full truncate px-2.5 pb-1.5 pt-3.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.84px] text-subtle">
                Library
              </div>
            )}
            {LISTS.map((l) => (
              <LibraryItem
                key={l.tab}
                collapsed={collapsed}
                label={l.label}
                icon={l.icon}
                count={counts[l.tab]}
                badge={l.badge}
                selected={page === 'main' && tab === l.tab}
                onClick={() => showList(l.tab)}
              />
            ))}
          </nav>
        </div>
      </div>

      <div className="flex w-full flex-col gap-3">
        <NetworkPanel collapsed={collapsed} />
        <SideButton
          collapsed={collapsed}
          label="Settings"
          active={page === 'settings'}
          onClick={() => setPage(page === 'settings' ? 'main' : 'settings')}
          className={cn('h-10 py-2', page === 'settings' ? 'text-primary' : 'text-fg hover:text-primary', !collapsed && 'px-0')}
        >
          <span className="flex items-center gap-2">
            <Icon name="setting-2-bold" size={20} color="currentColor" />
            {!collapsed && <span className="text-[11px] font-semibold leading-5 text-fg">Settings</span>}
          </span>
        </SideButton>
      </div>
    </aside>
  )
}
