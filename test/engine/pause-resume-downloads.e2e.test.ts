/**
 * Pausing and resuming downloads (Pause all / Resume all transfers), over a local DHT.
 *
 * The bug this guards: a FINISHED download that was paused, then resumed after a restart, went
 * back to "seeking". Reopening as seeking rewrote its entry with the share's file list, which has
 * no local paths, so the download ran again and wrote a second copy ("name (1).mp3").
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { afterAll, expect, test } from 'vitest'
import { HyperdriveManager } from '@engine/hyperdrive/manager'
import { ManifestStore } from '@engine/hyperdrive/manifest-store'
import { downloadFromDrive } from '@engine/hyperdrive/downloader'

const require = createRequire(import.meta.url)
const createTestnet = require('hyperdht/testnet')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-pause-'))
let testnet: { bootstrap: Array<{ host: string; port: number }>; destroy: () => Promise<void> }
const managers: HyperdriveManager[] = []

afterAll(async () => {
  await Promise.all(managers.map((m) => m.stopAll({ persistState: false, force: true }).catch(() => undefined)))
  await testnet?.destroy()
  fs.rmSync(tmp, { recursive: true, force: true })
})

function manager(name: string) {
  const m = new HyperdriveManager({
    drivesDir: path.join(tmp, name, 'drives'),
    manifestPath: path.join(tmp, name, 'drives-state.json'),
    swarmOptions: { bootstrap: testnet.bootstrap }
  })
  managers.push(m)
  return m
}

test('a finished download, paused and resumed after a restart, seeds again without a second copy', async () => {
  testnet = await createTestnet(5)

  const srcDir = path.join(tmp, 'src')
  fs.mkdirSync(srcDir, { recursive: true })
  fs.writeFileSync(path.join(srcDir, 'meeting.mp3'), Buffer.alloc(400_000, 3))

  const sender = manager('sender')
  await sender.init()
  const share = await sender.createDrive([{ name: 'meeting.mp3', path: path.join(srcDir, 'meeting.mp3') }], {
    name: 'meeting.mp3',
    totalBytes: 400_000
  })

  // Receive and finish the download, then record it the way the backend does on completion.
  const receiver = manager('receiver')
  await receiver.init()
  const opened = await receiver.openDrive(share.shareLink)
  const session = receiver.activeDrives.get(opened.driveId)!
  const dest = path.join(tmp, 'downloads')
  const result = await downloadFromDrive(session.drive, {
    destDir: dest,
    totalBytes: opened.totalBytes,
    shareName: opened.shareName
  })
  expect(result.failed).toEqual([])
  const createdAt = receiver.getDriveEntry(opened.driveId)!.createdAt
  await receiver.addDriveEntry({
    id: opened.driveId,
    key: session.metadata?.key,
    shareLink: share.shareLink,
    name: opened.shareName,
    files: result.files,
    totalBytes: 400_000,
    localPath: dest,
    storagePath: path.join(receiver.drivesDir, opened.driveId),
    state: 'active',
    isUpload: false
  })
  const filesBefore = fs.readdirSync(dest)
  expect(filesBefore).toEqual(['meeting.mp3'])

  // Pause it (Pause all transfers), then quit.
  await receiver.stopDrive(opened.driveId)
  await receiver.pauseDriveEntry(opened.driveId)
  expect(receiver.getDriveEntry(opened.driveId)?.state).toBe('paused')
  await receiver.stopAll({ persistState: false, force: true })

  // Cold start: a paused drive stays paused.
  const restarted = manager('receiver')
  let askedToDownload = false
  restarted.on('drive-ready-to-download', () => {
    askedToDownload = true
  })
  await restarted.init()
  expect(restarted.activeDrives.has(opened.driveId)).toBe(false)

  // Resume: it seeds what it has.
  const entry = await restarted.resumeDrive(opened.driveId)
  expect(entry?.state).toBe('active')
  expect(restarted.activeDrives.has(opened.driveId)).toBe(true)
  expect(entry?.files.map((f) => f.path)).toEqual(result.files.map((f) => f.path))
  expect(entry?.createdAt).toBe(createdAt)
  await new Promise((r) => setTimeout(r, 1500))
  expect(askedToDownload).toBe(false)
  expect(fs.readdirSync(dest)).toEqual(['meeting.mp3'])
}, 60_000)

test('rewriting an entry keeps when it was added and where an unfinished download was writing', async () => {
  const dir = path.join(tmp, 'store')
  fs.mkdirSync(dir, { recursive: true })
  const store = new ManifestStore(path.join(dir, 'drives-state.json'), path.join(dir, 'drives'))
  await store.load()

  await store.add({ driveId: 'recv_1', state: 'seeking', isUpload: false, createdAt: 1_000, name: 'Film' })
  await store.recordPartialPaths('recv_1', { '/film.mkv': 'C:/Downloads/film.mkv' })

  // Reopening a seeking download rewrites its entry from the share's own file list.
  await store.add({ driveId: 'recv_1', state: 'seeking', isUpload: false, name: 'Film', files: [] })
  const entry = store.get('recv_1')!
  expect(entry.createdAt).toBe(1_000)
  expect(entry.partialPaths).toEqual({ '/film.mkv': 'C:/Downloads/film.mkv' })

  // A new drive under a new id starts clean.
  await store.add({ driveId: 'recv_2', state: 'seeking', isUpload: false, name: 'Other' })
  expect(store.get('recv_2')!.partialPaths).toBeUndefined()
})

test('a finished download an older build left "seeking" seeds again on the next start', async () => {
  const srcDir = path.join(tmp, 'src3')
  fs.mkdirSync(srcDir, { recursive: true })
  fs.writeFileSync(path.join(srcDir, 'app.dmg'), Buffer.alloc(250_000, 9))

  const sender = manager('sender-c')
  await sender.init()
  const share = await sender.createDrive([{ name: 'app.dmg', path: path.join(srcDir, 'app.dmg') }], {
    name: 'app.dmg',
    totalBytes: 250_000
  })

  const receiver = manager('receiver-c')
  await receiver.init()
  const opened = await receiver.openDrive(share.shareLink)
  const session = receiver.activeDrives.get(opened.driveId)!
  const dest = path.join(tmp, 'downloads-c')
  const result = await downloadFromDrive(session.drive, { destDir: dest, totalBytes: opened.totalBytes, shareName: opened.shareName })
  await receiver.addDriveEntry({
    id: opened.driveId,
    key: session.metadata?.key,
    shareLink: share.shareLink,
    name: opened.shareName,
    files: result.files,
    totalBytes: 250_000,
    localPath: dest,
    storagePath: path.join(receiver.drivesDir, opened.driveId),
    state: 'active',
    isUpload: false
  })
  // What the old Resume left behind: finished files on disk, state "seeking". Sender gone.
  receiver.getDriveEntry(opened.driveId)!.state = 'seeking'
  await (receiver as unknown as { store: { save(): Promise<void> } }).store.save()
  const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'receiver-c', 'drives-state.json'), 'utf8'))
  expect((saved.drives ?? saved)[opened.driveId].state).toBe('seeking')
  await receiver.stopAll({ persistState: false, force: true })
  await sender.stopAll({ persistState: false, force: true })

  const restarted = manager('receiver-c')
  let askedToDownload = false
  restarted.on('drive-ready-to-download', () => {
    askedToDownload = true
  })
  await restarted.init()
  expect(restarted.getDriveEntry(opened.driveId)?.state).toBe('active')
  expect(restarted.activeDrives.has(opened.driveId)).toBe(true)
  expect(askedToDownload).toBe(false)
  expect(fs.readdirSync(dest)).toEqual(['app.dmg'])
}, 60_000)
