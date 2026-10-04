import { contextBridge, ipcRenderer } from 'electron'

export type Frame = {
  dataUrl: string
  width: number
  height: number
  scaleFactor: number
}

/** A live-screen source for recording: desktopCapturer id + native pixel size. */
export type DisplaySource = { id: string; width: number; height: number }

/** A selectable capture source (a screen or a window) with a preview thumbnail. */
export type RecordSourceInfo = { id: string; name: string; type: 'screen' | 'window'; thumbnail: string }

/**
 * Usable area of the display, in overlay-window coordinates — the Dock and menu bar
 * excluded. Overlay chrome must be positioned against this, not against
 * window.innerWidth/Height, which cover the full display including those strips.
 */
export type WorkArea = { x: number; y: number; w: number; h: number }

/** What the overlay renderer needs to know about the current capture session. */
/** What `systemPreferences.getMediaAccessStatus` can say, plus the non-macOS case. */
export type ScreenPermission =
  | 'granted'
  | 'denied'
  | 'restricted'
  | 'not-determined'
  | 'unknown'
  | 'not-applicable'

/** One capture as the library shows it. Mirrors main's LibraryEntry. */
export type LibraryEntry = {
  path: string
  name: string
  kind: 'screenshot' | 'recording' | 'session'
  capturedAt: string
  bytes: number
  durationMs: number | null
  mediaPath: string | null
  reportPath: string | null
  consoleErrors: number
  failedRequests: number
  steps: number
  markers: number
}

/**
 * What the home window's detail should show. Mirrors main's `CaptureView`.
 *
 * `report` is the capture's report, rendered on request and served on its own scheme so
 * it can be framed without running inside this renderer. `media` is a capture with no
 * report to render — a loose screenshot, which is most of them.
 */
export type CaptureView =
  | {
      kind: 'report'
      url: string
      /** The capture's own markers, so the editor beside the frame has them to edit. */
      markers: Marker[]
      durationMs: number | null
      /** Whether the media is something a marker can point into. A still is not. */
      seekable: boolean
    }
  | { kind: 'media'; url: string; media: 'video' | 'image' }

/** Setup is collected and discarded; capturing is what reaches the report. */
export type SessionPhase = 'setup' | 'capturing'

/**
 * What the shell's sidebar reports. Mirrors main's `ShellStatus`.
 *
 * Polled rather than pushed: a permission is granted in System Settings, in another
 * application, and an agent attaching over MCP is not an event this process sees either.
 */
export type ShellStatus = {
  screenPermission: ScreenPermission
  /** Null when nothing is collecting. */
  sessionPhase: SessionPhase | null
  /**
   * Whether Claude Code is using snapit. Not a live-socket count — the transport closes
   * between calls, so that read "not attached" almost always. Mirrors main's `McpState`.
   */
  mcp:
    | { state: 'live'; sessions: number }
    | { state: 'idle'; sinceMs: number }
    | { state: 'stale'; sinceMs: number }
    | { state: 'never' }
  saveDir: string
  version: string
}

/** One failing endpoint, seen across every capture. Mirrors main's `FailingEndpoint`. */
export type FailingEndpoint = {
  endpoint: string
  failures: number
  captures: number
  statuses: number[]
  lastSeen: string
}

export type SlowEndpoint = { endpoint: string; samples: number; p95Ms: number; medianMs: number }

/** What every capture together says. Mirrors main's `Analytics`. Local to this machine. */
export type Analytics = {
  captures: number
  withFindings: number
  bytes: number
  consoleErrors: number
  requests: number
  failedRequests: number
  firstCapturedAt: string | null
  lastCapturedAt: string | null
  byKind: Record<'screenshot' | 'recording' | 'session', number>
  failingEndpoints: FailingEndpoint[]
  slowest: SlowEndpoint[]
  days: { day: string; captures: number; errors: number }[]
}

/** Mirrors main's CapturePrefs; the compiler catches drift where the two meet. */
export type CapturePrefs = {
  fps: number
  silentFps: number
  quality: 'high' | 'balanced' | 'small'
  retroSec: number | null
  systemAudio: boolean
  mic: boolean
  silentFormat: 'mp4' | 'gif'
}

export type CaptureSession = (
  | { mode: 'screenshot'; frame: Frame }
  | {
      mode: 'record'
      source: DisplaySource
      /** Last time's bar settings, sent with the session so it opens correct, not default. */
      prefs: CapturePrefs
      /**
       * Skip the setup panel and record this source immediately. Set when snapit itself
       * knows what to record — the browser window it just opened.
       */
      auto?: { sourceId: string; confirm?: boolean }
    }
  | { mode: 'gif'; source: DisplaySource; prefs: CapturePrefs }
  | {
      mode: 'session'
      phase: SessionPhase
      /** Last time's audio settings: the bar offers them before the capture starts. */
      prefs: CapturePrefs
      /** The browser window could not be found, so this capture will have no video. */
      videoUnavailable?: boolean
    }
) & { workArea: WorkArea }

/**
 * Who is using snapit, and what they may do.
 *
 * Declared here rather than imported from main, like `Settings` above: preload is the IPC
 * contract, and a contract that reaches into the other side's internals is not one.
 */
export type IdentitySnapshot = {
  /** `local` until somebody signs in, and local again if that server stops answering. */
  mode: 'local' | 'connected'
  userId: string
  role: 'admin' | 'developer' | 'viewer'
  /** Everything this role may do. Ask this rather than testing `mode` or `role`. */
  permissions: readonly string[]
  /** Null when local. */
  workspace: { id: string; name: string } | null
  email: string | null
  /**
   * Set when a stored sign-in could not be restored because the server did not answer.
   * The session is kept — this is "showing local captures", not "signed out".
   */
  offlineReason: string | null
}

/** The Chrome collector extension, as Settings shows it. */
export type ExtensionStatus = {
  /** False when the folder is missing from the build — then nothing else here matters. */
  available: boolean
  /** Where to point chrome://extensions. Revealed rather than typed. */
  folder: string
  /** Pinned by manifest.key, so it is the same on every machine. */
  id: string
  version: string
  /** snapit has approved this extension's connection. */
  paired: boolean
  recording: boolean
}

/** What a server wants as a credential, so the prompt can ask for the right thing. */
export type SignInMethod = { provider: string; kind: string; detail: string }

export type Settings = {
  /** Keep the last N seconds of the screen. Off by default — see main/instantReplay.ts. */
  instantReplay: { enabled: boolean; seconds: number }
  screenshotHotkey: string
  recordHotkey: string
  gifHotkey: string
  replayHotkey: string
  saveDir: string
  bundleRecordings: boolean
  capture: CapturePrefs
}

/** A moment marked while a recording ran, in milliseconds from its first frame. */
export type Marker = { atMs: number; note: string }

/** What the renderer knows about a finished capture that the main process cannot derive. */
export type CaptureDetails = {
  markers: Marker[]
  /**
   * Length of the saved file. Only the wall clock is visible to main, which is wrong
   * whenever the front of the recording was discarded.
   */
  durationMs: number
}

/** A newer release available on GitHub (from the About window's update check). */
export type UpdateInfo = { version: string; notesUrl: string; downloadUrl: string }

/** An existing image opened for editing (renderer-safe: no disk path). */
export type EditImage = { dataUrl: string; name: string; ext: string }

const api = {
  /** Fetch the current capture session (mode + frozen frame for screenshots). */
  getSession: (): Promise<CaptureSession | null> => ipcRenderer.invoke('capture:get-session'),
  /** Subscribe to session pushes for the reused overlay (null on dismiss). Returns an unsubscribe. */
  onSession: (cb: (session: CaptureSession | null) => void): (() => void) => {
    const handler = (_e: unknown, session: CaptureSession | null): void => cb(session)
    ipcRenderer.on('capture:session', handler)
    return () => ipcRenderer.removeListener('capture:session', handler)
  },
  /** Tell main the pushed capture has painted, so it can reveal the overlay flicker-free. */
  signalOverlayReady: (): void => ipcRenderer.send('overlay:ready'),
  /** Copy a (cropped) PNG data URL to the clipboard; closes the overlay. */
  copyImage: (dataUrl: string): void => ipcRenderer.send('capture:copy', dataUrl),
  /** Save a PNG to the configured folder; returns the path. Closes the overlay. */
  saveImage: (dataUrl: string): Promise<string> => ipcRenderer.invoke('capture:save', dataUrl),
  /** Save-as via a native dialog; returns the path or null if cancelled. */
  saveImageAs: (dataUrl: string): Promise<string | null> => ipcRenderer.invoke('capture:save-as', dataUrl),
  /** Dismiss the capture overlay (e.g. on Esc / cancel). */
  closeOverlay: (): void => ipcRenderer.send('overlay:close'),
  /** Switch the current GIF setup to a video recording (better for Slack/GitHub/Jira). */
  recordVideoInstead: (): void => ipcRenderer.send('capture:switch-to-record'),
  /** Abandon this recording and open a browser snapit collects from instead. */
  captureWebApp: (): void => ipcRenderer.send('capture:web-app'),
  /** macOS screen-recording status, or 'not-applicable' elsewhere. */
  screenPermission: (): Promise<ScreenPermission> => ipcRenderer.invoke('welcome:permission'),
  /** Open the Privacy pane where the permission is granted. */
  openScreenSettings: (): void => ipcRenderer.send('welcome:open-settings'),
  /** Mark first run as done and close the welcome. */
  finishWelcome: (): void => ipcRenderer.send('welcome:done'),
  /** Every capture in the save folder, newest first. */
  listLibrary: (): Promise<LibraryEntry[]> => ipcRenderer.invoke('library:list'),
  /** A capture's thumbnail as a data URL, or null when the platform cannot make one. */
  captureThumbnail: (path: string): Promise<string | null> => ipcRenderer.invoke('library:thumbnail', path),
  /**
   * Where to show a capture inside the app, and how. Rejects when there is nothing
   * readable left, which the detail says on the page rather than showing an empty pane.
   */
  viewCapture: (path: string): Promise<CaptureView> => ipcRenderer.invoke('home:view', path),
  /**
   * Replace a capture's markers, resolving to what was stored.
   *
   * The whole list rather than one edit: the editor holds the list it is showing, and
   * main validates whatever arrives against the recording's own duration — so there is
   * no second copy of the editing rules on the far side of the IPC.
   */
  setMarkers: (path: string, markers: Marker[]): Promise<Marker[]> =>
    ipcRenderer.invoke('library:set-markers', path, markers),
  /** Open a capture in whatever the OS uses for it — the report, or the media itself. */
  openCapture: (path: string): Promise<string> => ipcRenderer.invoke('library:open', path),
  revealCapture: (path: string): void => ipcRenderer.send('library:reveal', path),
  /**
   * Rename a capture — its folder, or its file. Resolves to the new path; rejects with a
   * message naming the rule that was broken, which the field shows as-is.
   */
  renameCapture: (path: string, name: string): Promise<string> =>
    ipcRenderer.invoke('library:rename', path, name),
  copyCaptureMarkdown: (path: string): Promise<void> => ipcRenderer.invoke('library:copy-markdown', path),
  /** Write the capture as one self-contained .html; resolves null if the user cancels. */
  shareCapture: (path: string): Promise<string | null> => ipcRenderer.invoke('library:share', path),
  editCapture: (path: string): Promise<void> => ipcRenderer.invoke('library:edit', path),
  /** Confirmed by a native dialog in main; resolves false when the user backs out. */
  deleteCapture: (path: string, name: string): Promise<boolean> =>
    ipcRenderer.invoke('library:delete', path, name),
  /**
   * Fires when an image has been opened for editing, so the window shows the editor.
   * The image itself is fetched with `getEditSession`, as it always was.
   */
  onEditImage: (cb: () => void): (() => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('edit:opened', handler)
    return () => ipcRenderer.removeListener('edit:opened', handler)
  },
  /** Fires when main has released the image, so the editor route steps aside. */
  onEditClosed: (cb: () => void): (() => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('edit:closed', handler)
    return () => ipcRenderer.removeListener('edit:closed', handler)
  },
  /** Fires when a capture is saved, so the app can show it rather than Finder. */
  onShowCapture: (cb: (path: string) => void): (() => void) => {
    const handler = (_e: unknown, path: string): void => cb(path)
    ipcRenderer.on('home:show-capture', handler)
    return () => ipcRenderer.removeListener('home:show-capture', handler)
  },
  /** Fires when a capture is written, so an open library does not go stale. */
  onLibraryChanged: (cb: () => void): (() => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('library:changed', handler)
    return () => ipcRenderer.removeListener('library:changed', handler)
  },
  /** What the shell's sidebar shows. Cheap enough to poll. */
  shellStatus: (): Promise<ShellStatus> => ipcRenderer.invoke('shell:status'),
  /**
   * Everything the save folder says together. Reads every HAR in the window, so it is
   * asked for when the Analytics route opens rather than on a timer.
   */
  readAnalytics: (): Promise<Analytics> => ipcRenderer.invoke('analytics:read'),
  /** Reveal the save folder in Finder. */
  openSaveFolder: (): void => ipcRenderer.send('app:open-save-folder'),
  /** Pick an image from disk and open it in the editor window. */
  openImageToEdit: (): Promise<void> => ipcRenderer.invoke('app:open-image'),
  /** The `claude mcp add` line for this machine, token included. */
  mcpSetupCommand: (): Promise<string> => ipcRenderer.invoke('mcp:setup-command'),
  /** Confirmed by a native dialog in main; disconnects whatever held the old token. */
  regenerateMcpToken: (): Promise<void> => ipcRenderer.invoke('mcp:regenerate'),
  /** Put plain text on the clipboard. */
  copyText: (text: string): void => ipcRenderer.send('app:copy-text', text),
  /** Launch a browser snapit collects from. The one action with a right moment. */
  startWebCapture: (): void => ipcRenderer.send('session:start'),
  /**
   * Start a capture from inside the app. The hotkeys do the same thing without the
   * window; this is for the surface someone is already looking at.
   *
   * The window hides first, or snapit ends up in its own screenshot.
   */
  startCapture: (mode: 'screenshot' | 'record' | 'gif'): void => ipcRenderer.send('capture:start', mode),
  /** End setup and start keeping what the browser does. */
  beginWebCapture: (): void => ipcRenderer.send('session:begin-capture'),
  /** Stop the session and write its bundle. */
  stopWebCapture: (): void => ipcRenderer.send('session:stop'),
  /** List capturable sources (screens + windows) with preview thumbnails. */
  listSources: (): Promise<RecordSourceInfo[]> => ipcRenderer.invoke('record:list-sources'),
  /** Set the next recording's system/loopback audio + source id (before getDisplayMedia). */
  prepareRecording: (systemAudio: boolean, sourceId: string): Promise<void> =>
    ipcRenderer.invoke('record:prepare', { systemAudio, sourceId }),
  /** Persist a finished recording (bytes + container ext + markers); closes the overlay. Returns the path. */
  saveRecording: (data: ArrayBuffer, ext: string, details?: CaptureDetails): Promise<string> =>
    ipcRenderer.invoke('record:save', data, ext, details ?? null),
  /** Persist a finished GIF (encoded bytes + details); closes the overlay. Returns the path. */
  saveGif: (data: ArrayBuffer, details?: CaptureDetails): Promise<string> =>
    ipcRenderer.invoke('gif:save', data, details ?? null),
  /** The image currently open for editing (data URL + display name + format). */
  getEditSession: (): Promise<EditImage | null> => ipcRenderer.invoke('edit:get'),
  /** Overwrite the original file (confirmed in main); returns the path or null. Closes the editor. */
  saveEdit: (dataUrl: string): Promise<string | null> => ipcRenderer.invoke('edit:save', dataUrl),
  /** Save the edited image as a new copy via a dialog; returns the path or null. Closes the editor. */
  saveEditCopy: (dataUrl: string): Promise<string | null> => ipcRenderer.invoke('edit:save-copy', dataUrl),
  /** Dismiss the image editor window without saving. */
  closeEditor: (): void => ipcRenderer.send('edit:close'),
  /** Toggle overlay click-through while recording (the Stop pill stays interactive). */
  setMouseIgnore: (ignore: boolean): void => ipcRenderer.send('record:set-ignore-mouse', ignore),
  /** Subscribe to stop-recording requests (record hotkey pressed again). Returns an unsubscribe. */
  onStopRecording: (cb: () => void): (() => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('record:stop', handler)
    return () => ipcRenderer.removeListener('record:stop', handler)
  },
  /** Subscribe to marker-hotkey presses while recording. Returns an unsubscribe. */
  onMarkRequest: (cb: () => void): (() => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('record:marker', handler)
    return () => ipcRenderer.removeListener('record:marker', handler)
  },
  /** App identity for the About window. */
  getAppInfo: (): Promise<{ version: string }> => ipcRenderer.invoke('app:get-info'),
  /** Check GitHub for a newer release; resolves null when up to date. */
  checkForUpdate: (): Promise<UpdateInfo | null> => ipcRenderer.invoke('app:check-update'),
  /** Open an external https URL in the user's browser (About links). */
  openExternal: (url: string): void => ipcRenderer.send('app:open-external', url),
  /**
   * Surface a failure the user can see, as a notification. For the ones a renderer
   * discovers and main cannot — a microphone that would not open, an encoder that fell
   * over — so they do not end up only in a console nobody has open.
   */
  reportProblem: (title: string, body: string): void => ipcRenderer.send('app:report-problem', title, body),
  /**
   * Instant replay. Only the hidden buffer window uses these — see main/instantReplay.ts.
   *
   * It is a window rather than a service because the encoder is WebCodecs, which lives in
   * a renderer; main drives it over these channels and never sees a frame.
   */
  replayReady: (): void => ipcRenderer.send('replay:ready'),
  replayArmed: (armed: boolean): void => ipcRenderer.send('replay:armed', armed),
  replayFailed: (why: string): void => ipcRenderer.send('replay:failed', why),
  replayRearm: (): void => ipcRenderer.send('replay:rearm'),
  replaySaved: (requestId: string, bytes: Uint8Array | null): void =>
    ipcRenderer.send('replay:saved', requestId, bytes),
  onReplayArm: (cb: (opts: { sourceId: string; seconds: number }) => void): (() => void) => {
    const handler = (_e: unknown, opts: { sourceId: string; seconds: number }): void => cb(opts)
    ipcRenderer.on('replay:arm', handler)
    return () => ipcRenderer.removeListener('replay:arm', handler)
  },
  onReplayDisarm: (cb: () => void): (() => void) => {
    const handler = (): void => cb()
    ipcRenderer.on('replay:disarm', handler)
    return () => ipcRenderer.removeListener('replay:disarm', handler)
  },
  onReplaySave: (cb: (requestId: string) => void | Promise<void>): (() => void) => {
    const handler = (_e: unknown, id: string): void => void cb(id)
    ipcRenderer.on('replay:save', handler)
    return () => ipcRenderer.removeListener('replay:save', handler)
  },

  /** Instant replay, as Settings shows it. */
  replayState: (): Promise<
    | { status: 'off' }
    | { status: 'arming' }
    | { status: 'armed'; seconds: number }
    | { status: 'failed'; why: string }
  > => ipcRenderer.invoke('replay:state'),

  /** Settings. */
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  /**
   * Who is using snapit and what they may do. Locally this is the installer, who may do
   * everything; when a workspace is configured it is whoever signed in. Views ask this
   * rather than testing which mode they are in — see `src/main/identity.ts`.
   */
  getIdentity: (): Promise<IdentitySnapshot> => ipcRenderer.invoke('identity:get'),
  /** Chrome extension: where it is, whether it is paired, whether it is recording. */
  extensionStatus: (): Promise<ExtensionStatus> => ipcRenderer.invoke('extension:status'),
  revealExtension: (): void => ipcRenderer.send('extension:reveal'),
  /**
   * Open a short window in which the extension may collect its token. Pairing is a thing
   * a person does once, so it is a button rather than a standing permission.
   */
  allowExtensionPairing: (): Promise<{ until: number }> => ipcRenderer.invoke('extension:allow-pairing'),
  /** Ask a server how it wants to be signed in to, before prompting for anything. */
  describeSignIn: (serverUrl: string): Promise<SignInMethod> =>
    ipcRenderer.invoke('auth:describe', serverUrl),
  /** Rejects with the server's own message — "not a member", "that code expired". */
  signIn: (serverUrl: string, credential: string): Promise<{ ok: true }> =>
    ipcRenderer.invoke('auth:sign-in', serverUrl, credential),
  signOut: (): Promise<{ ok: true }> => ipcRenderer.invoke('auth:sign-out'),
  setSettings: (partial: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke('settings:set', partial),
  browseDir: (): Promise<string | null> => ipcRenderer.invoke('settings:browse-dir')
}

contextBridge.exposeInMainWorld('snapit', api)

export type SnapitApi = typeof api
