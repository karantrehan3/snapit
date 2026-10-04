import { join } from 'path'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { randomBytes } from 'crypto'
import { app } from 'electron'
import { coerceCapture, defaultCapture, type CapturePrefs } from './capturePrefs'

export type { CapturePrefs }

export type Settings = {
  screenshotHotkey: string
  recordHotkey: string
  gifHotkey: string
  /** Save what instant replay is holding. Does nothing while it is off. */
  replayHotkey: string
  saveDir: string
  /**
   * Write recordings as a bundle folder (media + meta.json + report.html) instead of
   * a loose file. The media keeps the name it would have had either way.
   */
  bundleRecordings: boolean
  /** Bearer token the local MCP server requires — generated once, never renderer-settable. */
  mcpToken: string
  /**
   * Whoever installed this copy. Generated once and never renderer-settable, like
   * `mcpToken`. There is no account behind it and no network: it is the local half of
   * `ROADMAP.md` M3.1, so that "who is this" has an answer before there is a server to
   * ask. If this install later signs in to one, this is the record that gets promoted.
   */
  ownerId: string
  /** Bearer token the Chrome extension presents. Generated once, never renderer-settable. */
  collectorToken: string
  /** Port the local MCP server listens on (127.0.0.1 only). */
  mcpPort: number
  /**
   * Keep the last N seconds of the screen, so a bug need not be reproduced.
   *
   * Off by default and deliberately so: armed, snapit is continuously capturing a
   * display. That is a posture somebody opts into, not one they discover.
   */
  instantReplay: { enabled: boolean; seconds: number }
  /** What the capture bar was set to last time. See capturePrefs.ts. */
  capture: CapturePrefs
  /**
   * Whether the welcome has been through. Not settable from `settings:set` — only the
   * welcome window's own "done" marks it, so a stray write cannot skip first run for
   * someone who has not had it.
   */
  hasSeenWelcome: boolean
}

const DEFAULT_MCP_PORT = 47317

function defaults(): Settings {
  return {
    screenshotHotkey: 'CommandOrControl+Shift+9',
    recordHotkey: 'CommandOrControl+Shift+8',
    gifHotkey: 'CommandOrControl+Shift+7',
    replayHotkey: 'CommandOrControl+Shift+6',
    saveDir: join(app.getPath('pictures'), 'snapit'),
    bundleRecordings: true,
    mcpToken: randomBytes(24).toString('hex'),
    ownerId: `usr-${randomBytes(8).toString('hex')}`,
    collectorToken: randomBytes(24).toString('hex'),
    mcpPort: DEFAULT_MCP_PORT,
    instantReplay: { enabled: false, seconds: 30 },
    capture: defaultCapture(),
    hasSeenWelcome: false
  }
}

/** Only the three windows the UI offers; anything else is somebody editing the file. */
const REPLAY_SECONDS = [30, 60, 180]

function coerceReplay(raw: unknown): Settings['instantReplay'] {
  const o = (raw ?? {}) as Record<string, unknown>
  const seconds = typeof o.seconds === 'number' && REPLAY_SECONDS.includes(o.seconds) ? o.seconds : 30
  return { enabled: o.enabled === true, seconds }
}

let cache: Settings | null = null

const file = (): string => join(app.getPath('userData'), 'settings.json')

/** Validate persisted/incoming data field-by-field, falling back to defaults. */
function coerce(raw: unknown): Settings {
  const d = defaults()
  if (!raw || typeof raw !== 'object') return d
  const o = raw as Record<string, unknown>
  return {
    screenshotHotkey: typeof o.screenshotHotkey === 'string' ? o.screenshotHotkey : d.screenshotHotkey,
    recordHotkey: typeof o.recordHotkey === 'string' ? o.recordHotkey : d.recordHotkey,
    gifHotkey: typeof o.gifHotkey === 'string' ? o.gifHotkey : d.gifHotkey,
    replayHotkey: typeof o.replayHotkey === 'string' ? o.replayHotkey : d.replayHotkey,
    saveDir: typeof o.saveDir === 'string' ? o.saveDir : d.saveDir,
    bundleRecordings: typeof o.bundleRecordings === 'boolean' ? o.bundleRecordings : d.bundleRecordings,
    mcpToken: typeof o.mcpToken === 'string' && o.mcpToken.length > 0 ? o.mcpToken : d.mcpToken,
    ownerId: typeof o.ownerId === 'string' && o.ownerId.length > 0 ? o.ownerId : d.ownerId,
    collectorToken:
      typeof o.collectorToken === 'string' && o.collectorToken.length > 0
        ? o.collectorToken
        : d.collectorToken,
    mcpPort: typeof o.mcpPort === 'number' && Number.isInteger(o.mcpPort) ? o.mcpPort : d.mcpPort,
    instantReplay: coerceReplay(o.instantReplay),
    capture: coerceCapture(o.capture),
    hasSeenWelcome: o.hasSeenWelcome === true
  }
}

/** Keep only known, correctly-typed fields from an untrusted partial. */
function sanitize(partial: Partial<Settings>): Partial<Settings> {
  const o = (partial ?? {}) as Record<string, unknown>
  const out: Partial<Settings> = {}
  if (typeof o.screenshotHotkey === 'string') out.screenshotHotkey = o.screenshotHotkey
  if (typeof o.recordHotkey === 'string') out.recordHotkey = o.recordHotkey
  if (typeof o.gifHotkey === 'string') out.gifHotkey = o.gifHotkey
  if (typeof o.replayHotkey === 'string') out.replayHotkey = o.replayHotkey
  if (typeof o.saveDir === 'string') out.saveDir = o.saveDir
  if (typeof o.bundleRecordings === 'boolean') out.bundleRecordings = o.bundleRecordings
  if (o.capture !== undefined) out.capture = coerceCapture(o.capture)
  if (o.instantReplay !== undefined) out.instantReplay = coerceReplay(o.instantReplay)
  return out
}

function persist(settings: Settings): void {
  try {
    writeFileSync(file(), JSON.stringify(settings, null, 2))
  } catch (err) {
    console.error('[snapit] failed to write settings:', err)
  }
}

export function getSettings(): Settings {
  if (cache) return cache
  try {
    cache = existsSync(file()) ? coerce(JSON.parse(readFileSync(file(), 'utf-8'))) : defaults()
  } catch (err) {
    console.error('[snapit] failed to read settings, using defaults:', err)
    cache = defaults()
  }
  // Persist once per process on first load — this is what makes a freshly-generated
  // mcpToken (new install, or an old settings.json from before it existed) stable
  // across restarts instead of silently regenerating until something else writes it.
  persist(cache)
  return cache
}

export function setSettings(partial: Partial<Settings>): Settings {
  cache = { ...getSettings(), ...sanitize(partial) }
  persist(cache)
  return cache
}

/** Mark first run as done. Deliberately not reachable through `settings:set`. */
export function markWelcomeSeen(): Settings {
  cache = { ...getSettings(), hasSeenWelcome: true }
  persist(cache)
  return cache
}

/** Replace the MCP bearer token — e.g. if it may have leaked. Not reachable via settings:set. */
export function regenerateMcpToken(): Settings {
  cache = { ...getSettings(), mcpToken: randomBytes(24).toString('hex') }
  persist(cache)
  return cache
}
