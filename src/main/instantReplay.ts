import { randomUUID } from 'crypto'
import { join } from 'path'
import { BrowserWindow, desktopCapturer, ipcMain, screen } from 'electron'
import { loadRenderer } from './windows'

/**
 * Keeping the last N seconds, so a bug does not have to be reproduced.
 *
 * The feature `ROADMAP.md` has named as the one Jam has and snapit does not since M1.2.
 * The encoder was always ready; what was missing is the posture — snapit watching the
 * screen with nobody having pressed Record.
 *
 * **It is off by default and that is not a default to change lightly.** Armed, snapit is
 * continuously capturing a display. macOS shows its screen-recording indicator the whole
 * time, which is correct and should not be worked around: somebody who has forgotten this
 * is on deserves to be reminded by their own menu bar rather than by a file.
 *
 * The buffer lives in a hidden window because the capture overlay is shown, hidden and
 * re-rendered constantly, and a buffer that survives all of that would be one that
 * occasionally does not. This window has one job and never appears.
 */

/** Whichever display the pointer is on when arming — the one being worked on. */
const displayForReplay = (): Electron.Display => screen.getDisplayNearestPoint(screen.getCursorScreenPoint())

export type ReplayState =
  | { status: 'off' }
  | { status: 'arming' }
  | { status: 'armed'; seconds: number }
  | { status: 'failed'; why: string }

/** How long a hidden window gets to say it is alive before sending anyway. */
const READY_TIMEOUT_MS = 8000
/** How long a save may take before the caller is given null instead of a hung promise. */
const SAVE_TIMEOUT_MS = 20_000

type Saved = { bytes: Uint8Array } | null

let win: BrowserWindow | null = null
let ready = false
let state: ReplayState = { status: 'off' }
let wanted: { seconds: number } | null = null
const waiting = new Map<string, (saved: Saved) => void>()
let onStateChange: (state: ReplayState) => void = () => {}

export const replayState = (): ReplayState => state

const setState = (next: ReplayState): void => {
  state = next
  onStateChange(next)
}

/** The source id for the display being buffered, or null when none can be read. */
async function displaySourceId(): Promise<string | null> {
  const display = displayForReplay()
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 0, height: 0 }
    })
    // `display_id` is the reliable join; the name is localised and the order is not stable.
    const match = sources.find((s) => s.display_id === String(display.id))
    return (match ?? sources[0])?.id ?? null
  } catch (err) {
    console.error('[snapit] could not list displays for instant replay:', err)
    return null
  }
}

function ensureWindow(): BrowserWindow {
  if (win && !win.isDestroyed()) return win
  ready = false
  win = new BrowserWindow({
    show: false,
    width: 320,
    height: 200,
    // Never shown, so it must not appear in the Dock's window list or ⌘` either.
    skipTaskbar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      // The buffer must keep encoding while the app is in the background, which is the
      // entire point — a throttled hidden window drops to one frame a second.
      backgroundThrottling: false
    }
  })
  win.on('closed', () => {
    win = null
    ready = false
  })
  loadRenderer(win, 'replay')
  return win
}

async function send(channel: string, payload?: unknown): Promise<void> {
  const target = ensureWindow()
  if (!ready) {
    await new Promise<void>((resolve) => {
      const once = (): void => {
        clearTimeout(timer)
        resolve()
      }
      // Removed on the way out: a wait that times out must not leave its listener
      // behind, or every slow start adds one more to ipcMain until Node warns.
      const timer = setTimeout(() => {
        ipcMain.removeListener('replay:ready', once)
        resolve()
      }, READY_TIMEOUT_MS)
      ipcMain.once('replay:ready', once)
    })
  }
  if (!target.isDestroyed()) target.webContents.send(channel, payload)
}

/** Tell the renderer to start buffering. Always sends; callers decide whether to skip. */
async function startBuffer(seconds: number): Promise<void> {
  wanted = { seconds }
  setState({ status: 'arming' })
  console.log(`[snapit] arming instant replay (${seconds}s)`)
  const sourceId = await displaySourceId()
  if (!sourceId) {
    setState({ status: 'failed', why: 'No display could be read for instant replay.' })
    return
  }
  await send('replay:arm', { sourceId, seconds })
}

/** Start buffering. No-op when already armed for the same window length. */
export async function armReplay(seconds: number): Promise<void> {
  // Settings calls this on every save, including ones that changed something else
  // entirely. Re-sending would restart the buffer and throw away the seconds it is
  // holding, so somebody toggling a checkbox would lose the replay they wanted.
  if (state.status === 'armed' && state.seconds === seconds) return
  await startBuffer(seconds)
}

export function disarmReplay(): void {
  wanted = null
  setState({ status: 'off' })
  if (win && !win.isDestroyed()) win.webContents.send('replay:disarm')
}

/**
 * Hand back what the buffer holds. Null when nothing is armed or the mux failed.
 *
 * The buffer restarts afterwards, so the next replay begins from now rather than
 * carrying frames somebody has already saved.
 */
export function saveReplay(): Promise<Saved> {
  if (state.status !== 'armed' || !win || win.isDestroyed()) return Promise.resolve(null)
  const id = randomUUID()
  return new Promise<Saved>((resolve) => {
    // Resolved by the renderer, or by this timeout — a save that hangs must not leave
    // the caller waiting on a promise that never settles.
    const timer = setTimeout(() => {
      waiting.delete(id)
      resolve(null)
    }, SAVE_TIMEOUT_MS)
    waiting.set(id, (saved) => {
      clearTimeout(timer)
      resolve(saved)
    })
    win!.webContents.send('replay:save', id)
  })
}

/** Wire the renderer's replies. Called once, at startup. */
export function registerReplayIpc(onChange: (state: ReplayState) => void): void {
  onStateChange = onChange

  ipcMain.on('replay:ready', () => {
    ready = true
    // A window announcing itself while we already believe it is armed has reloaded —
    // HMR in development, a replaced renderer otherwise — and its encoder went with it.
    // Only from `armed`: `replay:ready` also fires mid-arm on every window that is
    // created, and re-arming on that would send two.
    if (state.status !== 'armed' || !wanted) return
    void startBuffer(wanted.seconds).catch((err: unknown) => {
      console.error('[snapit] could not re-arm instant replay after a reload:', err)
    })
  })

  ipcMain.on('replay:armed', (_event, armed: boolean) => {
    if (armed && wanted) {
      // Logged because it is the one place a person can confirm that snapit is watching
      // the screen without a window open. Silence here was indistinguishable from
      // failure while this was being built, which is the point.
      console.log(`[snapit] instant replay armed — keeping the last ${wanted.seconds}s`)
      setState({ status: 'armed', seconds: wanted.seconds })
    } else if (!armed && state.status !== 'failed') {
      console.log('[snapit] instant replay off')
      setState({ status: 'off' })
    }
  })

  ipcMain.on('replay:failed', (_event, why: unknown) => {
    console.warn('[snapit] instant replay failed:', why)
    setState({ status: 'failed', why: typeof why === 'string' ? why : 'Instant replay stopped.' })
  })

  ipcMain.on('replay:saved', (_event, id: string, bytes: Uint8Array | null) => {
    const resolve = waiting.get(id)
    waiting.delete(id)
    resolve?.(bytes ? { bytes } : null)
  })

  // After a save the renderer has stopped its encoder and is waiting to be told to
  // start again. `startBuffer` rather than `armReplay`, because state still says armed
  // and that is precisely the call `armReplay` skips — going through it left snapit
  // reporting a buffer that had not been running since the last save.
  ipcMain.on('replay:rearm', () => {
    if (!wanted) return
    void startBuffer(wanted.seconds).catch((err: unknown) => {
      console.error('[snapit] could not re-arm instant replay after a save:', err)
    })
  })
}

export function stopReplay(): void {
  disarmReplay()
  if (win && !win.isDestroyed()) win.destroy()
  win = null
}
