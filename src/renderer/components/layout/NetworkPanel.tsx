/**
 * NetworkPanel — the status card at the bottom of the sidebar.
 *
 * Compact (Figma): Wi-Fi icon + state, then outbound and inbound speed
 * stacked in a column. Clicking it opens the extension with the details the
 * design leaves out: inbound and outbound speed with labels, what moved this
 * session and which DHT the engine is on. In the expanded sidebar the
 * extension unfolds in place above the card (and the choice is remembered).
 * Under it sits Pearkit's "Pause all transfers": it pauses every live share,
 * seeding download and download in progress, then reads "Resume all
 * transfers" until those are resumed (see controllers/drive-actions.ts).
 * In the folded sidebar it is Pearkit's NetworkStatusCard `compact`: a 34px
 * square with a status dot (glowing when connected, breathing while
 * connecting), the state and peer count in its tooltip; clicking it opens the
 * details in a popover beside it.
 *
 * The icon's colour follows networkLevel(): Not reachable (no network, or no DHT
 * bootstrap server answers), Reachable (the DHT answers) and Connected (a
 * peer connection is open).
 *
 * There is no peer count: every drive runs its own swarm, so one remote
 * device shows up once per drive it is connected to and the total means
 * nothing.
 *
 * @example <NetworkPanel collapsed={false} />
 */
import { useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { formatBootstrapList } from '@shared/bootstrap'
import type { EngineStatus, NetworkStats } from '@shared/engine'
import { isAllPaused, pauseAllTransfers, resumeAllTransfers } from '../../controllers/drive-actions'
import { useDismiss } from '../../hooks/useDismiss'
import { cn } from '../../lib/cn'
import { formatBytes, formatSpeed } from '../../lib/format'
import { networkLevel, type NetworkLevel } from '../../lib/network-level'
import { useDrivesStore } from '../../stores/drives-store'
import { useNetworkStore } from '../../stores/network-store'
import { useSettingsStore } from '../../stores/settings-store'
import { Icon } from 'pearkit'
import { VIcon } from '../ui/VIcon'

const TONE_TEXT = { online: 'text-online', warning: 'text-warning', danger: 'text-danger', muted: 'text-subtle' } as const

const DOT_BG = { online: 'bg-online', warning: 'bg-warning', danger: 'bg-danger', muted: 'bg-subtle' } as const

/** Pearkit StatusDot, 8px: glows when connected, breathes while connecting. */
function StatusDot({ level }: { level: NetworkLevel }) {
  return (
    <span
      aria-hidden
      className={cn(
        'h-2 w-2 shrink-0 rounded-full',
        DOT_BG[level.tone],
        level.label === 'Connected' && 'shadow-[0_0_6px_rgb(var(--pd-online)/0.7)]',
        (level.label === 'Connecting' || level.label === 'Starting') && 'animate-breathe'
      )}
    />
  )
}

const peersText = (n: number) => `${n} ${n === 1 ? 'peer' : 'peers'}`

/**
 * Wi-Fi in the state's colour; Pearkit's wifi-slash when not reachable. The plain Wi-Fi is the
 * app's own (Pearkit has none); it goes when this card becomes Pearkit's NetworkStatusCard.
 */
function WifiIcon({ level }: { level: NetworkLevel }) {
  return level.label === 'Not reachable' ? (
    <span className={cn('shrink-0', TONE_TEXT[level.tone])}>
      <Icon name="wifi-slash" size={16} color="currentColor" />
    </span>
  ) : (
    <VIcon name="wifi" size={16} className={cn('shrink-0', TONE_TEXT[level.tone])} />
  )
}

const speedText = (bps: number) => formatSpeed(bps) || '0 B/s'

function Details({ stats, engine }: { stats: NetworkStats; engine: EngineStatus | null }) {
  // Hidden until asked for, so a screenshot or a screen share does not give it away.
  const [showAddress, setShowAddress] = useState(false)
  const source = !engine ? '—' : engine.bootstrapSource === 'public' ? 'Public DHT' : 'Custom bootstrap'
  // One line per DHT server, so a host:port is never split across lines.
  const servers = stats.dhtServers.length ? stats.dhtServers : (engine?.bootstrap ?? []).map((node) => formatBootstrapList([node]))
  const rows: Array<[string, React.ReactNode, string?]> = [
    [
      'Inbound',
      <span key="in" className="text-inbound">
        {speedText(stats.inbound)}
      </span>,
      'Download speed, all transfers'
    ],
    [
      'Outbound',
      <span key="out" className="text-primary">
        {speedText(stats.outbound)}
      </span>,
      'Upload speed, all shares'
    ],
    ['Received', formatBytes(stats.totalIn), 'since the engine started'],
    ['Sent', formatBytes(stats.totalOut), 'since the engine started']
  ]
  return (
    <dl className="flex flex-col gap-1.5 text-[10px]">
      {rows.map(([k, v, hint]) => (
        <div key={k} className="flex min-w-0 items-center justify-between gap-2" title={hint}>
          <dt className="shrink-0 font-medium text-muted">{k}</dt>
          <dd className="tabular min-w-0 truncate text-right font-semibold text-fg">{v}</dd>
        </div>
      ))}
      <div className="flex min-w-0 items-center justify-between gap-2">
        <dt className="shrink-0 font-medium text-muted">Network</dt>
        <dd className="min-w-0 truncate text-right font-semibold text-fg">{source}</dd>
      </div>
      {/* The DHT servers, hidden until asked for. Full width: a host:port wraps instead of being cut off. */}
      {servers.length > 0 &&
        (showAddress ? (
          <dd className="flex flex-col gap-0.5 rounded-[6px] bg-fg/5 px-2 py-1.5">
            {servers.map((server) => (
              <span key={server} className="tabular font-semibold text-fg [overflow-wrap:anywhere]">
                {server}
              </span>
            ))}
            <button
              type="button"
              onClick={() => setShowAddress(false)}
              className="mt-0.5 flex items-center gap-1 self-end rounded font-semibold text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <Icon name="eye-off-solid" size={12} color="currentColor" />
              Hide
            </button>
          </dd>
        ) : (
          <dd>
            <button
              type="button"
              onClick={() => setShowAddress(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-[6px] bg-fg/5 px-2 py-1.5 font-semibold text-muted transition-colors hover:bg-fg/[0.08] hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <Icon name="eye-solid" size={12} color="currentColor" />
              {servers.length === 1 ? 'Show address' : 'Show addresses'}
            </button>
          </dd>
        ))}
    </dl>
  )
}

function Popover({ anchorRef, onClose, children }: { anchorRef: RefObject<HTMLElement>; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const refs = useMemo(() => [ref as RefObject<HTMLElement>, anchorRef], [anchorRef])
  useDismiss(refs, true, onClose)
  const r = anchorRef.current?.getBoundingClientRect()
  const width = 196
  const left = r ? r.right + 8 : 72
  const bottom = r ? Math.max(8, window.innerHeight - r.bottom) : 8
  return createPortal(
    <div ref={ref} role="dialog" aria-label="Network" className="no-drag glass fixed z-[1000] rounded-lg p-3 shadow-menu animate-pop-in" style={{ left, bottom, width }}>
      {children}
    </div>,
    document.body
  )
}

/**
 * Opens and closes its content by sliding its height (and fading it), so what sits next to it
 * glides instead of jumping. Still with reduced motion.
 */
function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      aria-hidden={!open}
      // Folded content (the DHT address button) is skipped by Tab and clicks.
      // React 18 does not type `inert`; an empty string sets the plain HTML attribute.
      {...(open ? {} : ({ inert: '' } as Record<string, string>))}
      className={cn(
        'grid w-full transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}

export function NetworkPanel({ collapsed }: { collapsed: boolean }) {
  const stats = useNetworkStore((s) => s.stats)
  const engine = useSettingsStore((s) => s.engine)
  const expanded = useSettingsStore((s) => s.preferences.layout.networkDetails)
  const update = useSettingsStore((s) => s.updatePreferences)
  const [popover, setPopover] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const level = networkLevel(engine, stats)
  const pausedList = useSettingsStore((s) => s.preferences.transfers.pausedAll)
  // A boolean selector: progress ticks on other drives do not re-render the card.
  const paused = useDrivesStore((s) => isAllPaused(pausedList, s.drives))
  /** Pause / Resume in progress: which one, and how many transfers are done out of how many. */
  const [job, setJob] = useState<{ kind: 'pause' | 'resume'; done: number; total: number } | null>(null)
  const busy = job !== null
  const run = async (kind: 'pause' | 'resume') => {
    setJob({ kind, done: 0, total: 0 })
    try {
      await (kind === 'pause' ? pauseAllTransfers : resumeAllTransfers)((done, total) => setJob({ kind, done, total }))
    } finally {
      setJob(null)
    }
  }
  const fill = job && job.total > 0 ? job.done / job.total : 0
  const label = job
    ? `${job.kind === 'pause' ? 'Pausing' : 'Resuming'}${job.total > 0 ? ` ${Math.min(job.done + 1, job.total)} of ${job.total}` : ''}…`
    : paused
      ? 'Resume all transfers'
      : 'Pause all transfers'
  const toggle = () => (collapsed ? setPopover((o) => !o) : void update({ layout: { networkDetails: !expanded } }))
  const title = `${level.label} · ↓ ${speedText(stats.inbound)} · ↑ ${speedText(stats.outbound)}`

  if (collapsed) {
    const tip = `${level.label} · ${peersText(stats.peers)}`
    return (
      <>
        <button
          ref={buttonRef}
          type="button"
          onClick={toggle}
          title={tip}
          aria-label={`Network: ${tip}`}
          aria-expanded={popover}
          className="flex h-[34px] w-[34px] items-center justify-center self-center rounded-md border border-fg/[0.07] bg-fg/[0.04] transition-colors hover:bg-fg/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <StatusDot level={level} />
        </button>
        {popover && (
          <Popover anchorRef={buttonRef} onClose={() => setPopover(false)}>
            <div className="mb-2.5 flex items-center gap-2">
              <WifiIcon level={level} />
              <span className={cn('text-[11px] font-semibold', TONE_TEXT[level.tone])}>{level.label}</span>
            </div>
            <Details stats={stats} engine={engine} />
          </Popover>
        )}
      </>
    )
  }

  return (
    // The hover highlight covers the whole card, Pause button included.
    <div className="chip flex w-full flex-col rounded-md transition-colors hover:bg-fg/10">
      {/* Outside the toggle button: the details hold their own button (show / hide the DHT address). */}
      <Collapse open={expanded}>
        <div className="px-2 pt-2">
          <div className="w-full border-b border-fg/10 pb-2">
            <Details stats={stats} engine={engine} />
          </div>
        </div>
      </Collapse>
      <button
        type="button"
        onClick={toggle}
        title={expanded ? 'Hide network details' : 'Show network details'}
        aria-expanded={expanded}
        className="flex w-full flex-col rounded-md px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <div className="flex w-full items-center">
          <span className="flex h-[30px] items-center gap-2 overflow-hidden py-1.5">
            <WifiIcon level={level} />
            <span className={cn('truncate text-[10px] font-semibold leading-[18px]', TONE_TEXT[level.tone])}>{level.label}</span>
          </span>
          {/* Says the card opens: up while the details are hidden (they unfold above), down once they show. */}
          <Icon
            name="chevron-down"
            size={14}
            color="currentColor"
            className={cn('ml-auto text-muted transition-transform duration-200 ease-out motion-reduce:transition-none', !expanded && 'rotate-180')}
          />
        </div>
        <Collapse open={!expanded}>
          <div className="mt-1.5 flex w-full flex-col gap-1 pb-1">
            <span className="flex min-w-0 items-center gap-1.5 text-primary" title="Outbound (upload)">
              <VIcon name="upload-speed" size={12} />
              <span className="tabular truncate text-[10px] font-semibold leading-4 text-fg">{speedText(stats.outbound)}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-inbound" title="Inbound (download)">
              <VIcon name="download-speed" size={12} />
              <span className="tabular truncate text-[10px] font-semibold leading-4 text-fg">{speedText(stats.inbound)}</span>
            </span>
          </div>
        </Collapse>
      </button>
      {/* Pearkit NetworkStatusCard's action (Button subtle, sm): Pause all / Resume all transfers. */}
      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={() => void run(paused ? 'resume' : 'pause')}
          disabled={busy}
          aria-busy={busy}
          className={cn(
            'relative flex h-7 w-full items-center justify-center gap-1.5 overflow-hidden rounded-[6px] bg-fg/5 px-3 text-[13px] font-semibold leading-5 text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
            busy ? 'cursor-progress' : 'hover:bg-fg/[0.08] active:bg-fg/[0.12]'
          )}
        >
          {/* Fills left to right as each transfer is paused (or resumed). */}
          {busy && (
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 bg-primary/25 transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: `${fill * 100}%` }}
            />
          )}
          <span className="relative flex items-center gap-1.5">
            <Icon name={(job ? job.kind === 'resume' : paused) ? 'play' : 'pause'} size={13} color="currentColor" />
            <span className="tabular">{label}</span>
          </span>
        </button>
      </div>
    </div>
  )
}
