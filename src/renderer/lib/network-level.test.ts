import { describe, expect, it } from 'vitest'
import { EMPTY_NETWORK_STATS, type EngineStatus, type NetworkStats } from '@shared/engine'
import { networkCardState, networkLevel } from './network-level'

function engine(phase: EngineStatus['phase']): EngineStatus {
  return { phase } as EngineStatus
}

function stats(patch: Partial<NetworkStats>): NetworkStats {
  return { ...EMPTY_NETWORK_STATS, ...patch }
}

describe('networkLevel', () => {
  it('is Starting before the engine reports anything', () => {
    expect(networkLevel(null, stats({})).label).toBe('Starting')
  })

  it('is Connecting until the first DHT ping answers', () => {
    expect(networkLevel(engine('starting'), stats({ reachable: null })).label).toBe('Connecting')
    expect(networkLevel(engine('ready'), stats({ reachable: null })).label).toBe('Connecting')
  })

  it('is Not reachable when the DHT does not answer, even with the engine ready', () => {
    const level = networkLevel(engine('ready'), stats({ reachable: false }))
    expect(level).toMatchObject({ label: 'Not reachable', bars: 0 })
  })

  it('is Reachable when the DHT answers but no peer is connected', () => {
    const level = networkLevel(engine('ready'), stats({ reachable: true, connections: 0 }))
    expect(level).toMatchObject({ label: 'Reachable', bars: 2 })
  })

  it('is Connected with an open peer connection', () => {
    const level = networkLevel(engine('ready'), stats({ reachable: true, connections: 2 }))
    expect(level).toMatchObject({ label: 'Connected', bars: 3 })
  })

  it('is Not reachable when the engine failed', () => {
    expect(networkLevel(engine('error'), stats({ reachable: true })).label).toBe('Not reachable')
  })
})

describe('networkCardState', () => {
  const card = (e: EngineStatus | null, patch: Partial<NetworkStats>) => networkCardState(networkLevel(e, stats(patch)))

  it('is green (connected) when a peer is connected, or the DHT answers', () => {
    expect(card(engine('ready'), { reachable: true, connections: 2 })).toEqual({ state: 'connected', label: 'Connected' })
    expect(card(engine('ready'), { reachable: true, connections: 0 })).toEqual({ state: 'connected', label: 'Reachable' })
  })

  it('is yellow (connecting) while starting or waiting for the first DHT answer', () => {
    expect(card(null, {})).toEqual({ state: 'connecting', label: 'Starting…' })
    expect(card(engine('starting'), { reachable: null })).toEqual({ state: 'connecting', label: 'Connecting…' })
  })

  it('is grey (offline) when the DHT does not answer or the engine failed', () => {
    expect(card(engine('ready'), { reachable: false })).toEqual({ state: 'offline', label: 'Not reachable' })
    expect(card(engine('error'), { reachable: true })).toEqual({ state: 'offline', label: 'Not reachable' })
  })

  it('maps every level', () => {
    for (const label of ['Not reachable', 'Reachable', 'Connected', 'Connecting', 'Starting'] as const) {
      expect(networkCardState({ label, bars: 0, tone: 'muted' }).state).toMatch(/^(connected|connecting|offline)$/)
    }
  })
})
