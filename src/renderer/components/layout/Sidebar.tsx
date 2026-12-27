/**
 * Sidebar — Pearkit Sidebar: open (236px default, resizable) and folded to a 76px icon rail.
 *
 *   [▣ toggle]
 *   [↑ Send] [↓ Receive]                     (Pearkit buttons; folded: arrows only, stacked)
 *   Library: All Shares · Sharing now · Received · Favorites   (Pearkit SidebarSection + SidebarItems)
 *   …
 *   [network status card]                        (NetworkPanel)
 *   [⚙ Settings]
 *
 * Built from Pearkit's Sidebar, SidebarHeader, SidebarToggle, SidebarContent,
 * SidebarFooter and Button. The user folds it with the toggle (remembered in
 * preferences); on a window narrower than SIDEBAR_FOLD_WIDTH it is always
 * folded and the toggle is hidden. Its width is dragged with Pearkit's divider
 * on its right edge: drag far left to fold, back out to unfold, ←/→ when
 * focused, double-click or Enter for 236px.
 *
 *
 * @example <Sidebar collapsed={false} canToggle />
 */
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import {
  Button,
  Icon,
  Sidebar as PearkitSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarSection,
  SidebarSpacer,
  SidebarToggle,
  Tooltip,
  type IconName
} from 'pearkit'
import { SIDEBAR_WIDTH } from '@shared/preferences'
import { openSend } from '../../controllers/share'
import { useTabCounts } from '../../hooks/useDrives'
import { cn } from '../../lib/cn'
import { useSettingsStore } from '../../stores/settings-store'
import { useUiStore, type ListTab } from '../../stores/ui-store'
import { NetworkPanel } from './NetworkPanel'
import { MacWindowControls, useWindowFrame } from './WindowControls'

/** Library rows: label, icon and how the count is shown (a quiet number, or a tinted pill while there is one). */
const LISTS: Array<{ tab: ListTab; label: string; icon: IconName; badge?: 'warning' }> = [
  { tab: 'all', label: 'All Shares', icon: 'grid-1' },
  { tab: 'shares', label: 'Sharing now', icon: 'export', badge: 'warning' },
  { tab: 'received', label: 'Received', icon: 'import' },
  { tab: 'favorites', label: 'Favorites', icon: 'star-solid' }
]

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

/** Room the list keeps beside an open sidebar while it is dragged wider. */
const MIN_MAIN_WIDTH = 440

/** Folded: a tooltip names an icon-only button. Open: the label is on the button. */
function Labelled({ collapsed, label, children }: { collapsed: boolean; label: string; children: ReactNode }) {
  return collapsed ? (
    <Tooltip label={label} placement="right">
      {children}
    </Tooltip>
  ) : (
    <>{children}</>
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
  const setCollapsed = (folded: boolean) => void update({ layout: { sidebarCollapsed: folded } })
  // The list keeps MIN_MAIN_WIDTH beside the sidebar, never squeezing the sidebar under its minimum.
  const maxWidth = Math.max(SIDEBAR_WIDTH.min, Math.min(SIDEBAR_WIDTH.max, window.innerWidth - MIN_MAIN_WIDTH))

  const showList = (t: ListTab) => {
    setTab(t)
    setPage('main')
  }

  return (
    <PearkitSidebar
      // The divider stays while folded, so dragging it back out unfolds the sidebar. Not on a window too narrow to unfold.
      resizable={canToggle}
      collapseOnDrag={canToggle ? undefined : false}
      width={dragWidth ?? savedWidth}
      defaultWidth={SIDEBAR_WIDTH.default}
      minWidth={SIDEBAR_WIDTH.min}
      maxWidth={maxWidth}
      onWidthChange={setDragWidth}
      onResizeEnd={(w) => void update({ layout: { sidebarWidth: w } }).finally(() => setDragWidth(null))}
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
    >
      {/* Title-bar row: window controls + sidebar toggle. On a Mac (frameless) it also drags the window. */}
      <SidebarHeader dragRegion={frame === 'mac'}>
        {frame === 'mac' && <MacWindowControls />}
        {!collapsed && <SidebarSpacer />}
        {canToggle ? <SidebarToggle /> : !collapsed && <span className="h-6" aria-hidden />}
      </SidebarHeader>

      {/* Scrolls on a short window; the title-bar row above stays put. */}
      <SidebarContent className={cn(collapsed ? 'gap-3' : 'gap-4')}>
        {/* Send is primary with the glow, Receive secondary. Open: side by side with their labels.
            Folded: only the arrows, one above the other. */}
        <View className={cn('w-full gap-2', collapsed ? 'items-center' : 'flex-row')}>
          <Labelled collapsed={collapsed} label="Send">
            <Button variant="primary" size="lg" glow fill={!collapsed} icon="arrow-up" label={collapsed ? undefined : 'Send'} accessibilityLabel="Send" onPress={openSend} />
          </Labelled>
          <Labelled collapsed={collapsed} label="Receive">
            <Button
              variant="secondary"
              size="lg"
              fill={!collapsed}
              icon="arrow-down"
              label={collapsed ? undefined : 'Receive'}
              accessibilityLabel="Receive"
              onPress={() => openModal({ type: 'receive' })}
            />
          </Labelled>
        </View>

        <SidebarSection title="Library">
          {LISTS.map((l) => {
            const count = counts[l.tab]
            return (
              <SidebarItem
                key={l.tab}
                label={l.label}
                icon={l.icon}
                count={count}
                badge={l.badge && count > 0 ? { value: count, tone: l.badge } : undefined}
                selected={page === 'main' && tab === l.tab}
                onPress={() => showList(l.tab)}
              />
            )
          })}
        </SidebarSection>
      </SidebarContent>

      <SidebarFooter className="gap-3">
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
      </SidebarFooter>
    </PearkitSidebar>
  )
}
