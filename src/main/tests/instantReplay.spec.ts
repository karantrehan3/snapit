import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * The rolling buffer's controller — the half of instant replay that runs in the main
 * process and can therefore be tested without a screen.
 *
 * Everything here is about a feature whose failure mode is silence. Armed, snapit is
 * capturing a display; disarmed, it is not; and the only difference a person can see is
 * a menu-bar indicator and whether the hotkey produces a file. So the cases that matter
 * are the ones where state and reality could drift apart: a display that cannot be read,
 * a save with nothing armed, a renderer that reports failure, and two saves in flight.
 */

type Listener = (event: unknown, ...args: unknown[]) => void

const listeners = new Map<string, Listener[]>()
const ipcMain = {
  on: (channel: string, fn: Listener) => {
    listeners.set(channel, [...(listeners.get(channel) ?? []), fn])
  },
  once: (channel: string, fn: Listener) => {
    const wrapped: Listener = (...args) => {
      ipcMain.removeListener(channel, wrapped)
      fn(...args)
    }
    ipcMain.on(channel, wrapped)
  },
  removeListener: (channel: string, fn: Listener) => {
    listeners.set(
      channel,
      (listeners.get(channel) ?? []).filter((l) => l !== fn)
    )
  },
  listenerCount: (channel: string) => (listeners.get(channel) ?? []).length
}

/** What the renderer would send back. */
const emit = (channel: string, ...args: unknown[]): void => {
  for (const fn of [...(listeners.get(channel) ?? [])]) fn({}, ...args)
}

const sent: Array<{ channel: string; payload: unknown }> = []
const destroy = vi.fn()
let destroyed = false

class FakeWindow {
  webContents = { send: (channel: string, ...rest: unknown[]) => sent.push({ channel, payload: rest[0] }) }
  on = vi.fn()
  isDestroyed = (): boolean => destroyed
  destroy = destroy
}

let sources: Array<{ id: string; display_id: string }> = []
let sourcesThrows = false
let cursorDisplayId = 7

vi.mock('electron', () => ({
  BrowserWindow: FakeWindow,
  ipcMain,
  desktopCapturer: {
    getSources: async () => {
      if (sourcesThrows) throw new Error('no screen recording permission')
      return sources
    }
  },
  screen: {
    getCursorScreenPoint: () => ({ x: 0, y: 0 }),
    getDisplayNearestPoint: () => ({ id: cursorDisplayId })
  }
}))

// The hidden window announces itself the moment it loads, which is what the real
// renderer does on mount. Without this every `send` would sit out its ready timeout.
vi.mock('../windows', () => ({
  loadRenderer: () => queueMicrotask(() => emit('replay:ready'))
}))

const { armReplay, disarmReplay, registerReplayIpc, replayState, saveReplay, stopReplay } =
  await import('../instantReplay')

const states: Array<{ status: string }> = []
registerReplayIpc((s) => states.push(s))

/** Arm and let the renderer confirm, as a working machine would. */
async function arm(seconds = 30): Promise<void> {
  const armed = armReplay(seconds)
  await vi.waitFor(() => expect(sent.some((s) => s.channel === 'replay:arm')).toBe(true))
  emit('replay:armed', true)
  await armed
}

beforeEach(() => {
  stopReplay()
  destroyed = false
  sourcesThrows = false
  cursorDisplayId = 7
  sources = [
    { id: 'screen:1:0', display_id: '3' },
    { id: 'screen:2:0', display_id: '7' }
  ]
  sent.length = 0
  states.length = 0
  destroy.mockClear()
})

describe('arming', () => {
  test('buffers the display the pointer is on, not the first one listed', async () => {
    await arm(30)

    const arm1 = sent.find((s) => s.channel === 'replay:arm')
    expect(arm1?.payload).toEqual({ sourceId: 'screen:2:0', seconds: 30 })
    expect(replayState()).toEqual({ status: 'armed', seconds: 30 })
  })

  test('falls back to the first source when no display_id matches', async () => {
    cursorDisplayId = 99

    await arm(60)

    expect(sent.find((s) => s.channel === 'replay:arm')?.payload).toEqual({
      sourceId: 'screen:1:0',
      seconds: 60
    })
  })

  test('reports failure, not silence, when the displays cannot be read', async () => {
    sourcesThrows = true

    await armReplay(30)

    expect(replayState()).toEqual({
      status: 'failed',
      why: 'No display could be read for instant replay.'
    })
    expect(sent.some((s) => s.channel === 'replay:arm')).toBe(false)
  })

  test('is a no-op when already armed for the same window', async () => {
    await arm(30)
    sent.length = 0

    await armReplay(30)

    expect(sent).toEqual([])
  })

  test('re-arms when the window length changes', async () => {
    await arm(30)
    sent.length = 0

    await arm(180)

    expect(sent.find((s) => s.channel === 'replay:arm')?.payload).toEqual({
      sourceId: 'screen:2:0',
      seconds: 180
    })
    expect(replayState()).toEqual({ status: 'armed', seconds: 180 })
  })

  test('does not leave a ready listener behind once the window has loaded', async () => {
    await arm(30)
    await arm(60)

    expect(ipcMain.listenerCount('replay:ready')).toBe(1) // the permanent one only
  })
})

describe('disarming', () => {
  test('tells the renderer and reports off', async () => {
    await arm(30)

    disarmReplay()

    expect(sent.some((s) => s.channel === 'replay:disarm')).toBe(true)
    expect(replayState()).toEqual({ status: 'off' })
  })

  test('a renderer failure outranks a later off report', async () => {
    await arm(30)

    emit('replay:failed', 'The screen capture stopped.')
    emit('replay:armed', false)

    expect(replayState()).toEqual({ status: 'failed', why: 'The screen capture stopped.' })
  })

  test('a non-string failure reason still produces a sentence', async () => {
    await arm(30)

    emit('replay:failed', { code: 17 })

    expect(replayState()).toEqual({ status: 'failed', why: 'Instant replay stopped.' })
  })
})

describe('saving', () => {
  test('hands back the bytes the renderer muxed', async () => {
    await arm(30)
    const bytes = new Uint8Array([0, 0, 0, 24])

    const saving = saveReplay()
    const id = sent.find((s) => s.channel === 'replay:save')?.payload as string
    emit('replay:saved', id, bytes)

    expect(await saving).toEqual({ bytes })
  })

  test('resolves null when the mux produced nothing', async () => {
    await arm(30)

    const saving = saveReplay()
    emit('replay:saved', sent.find((s) => s.channel === 'replay:save')?.payload as string, null)

    expect(await saving).toBeNull()
  })

  test('resolves null rather than waiting when nothing is armed', async () => {
    expect(await saveReplay()).toBeNull()
    expect(sent.some((s) => s.channel === 'replay:save')).toBe(false)
  })

  test('two saves in flight each get their own bytes', async () => {
    await arm(30)
    const first = saveReplay()
    const second = saveReplay()
    const ids = sent.filter((s) => s.channel === 'replay:save').map((s) => s.payload as string)

    // Answered out of order on purpose: the id is the only thing tying a reply to a call.
    emit('replay:saved', ids[1], new Uint8Array([2]))
    emit('replay:saved', ids[0], new Uint8Array([1]))

    expect(await first).toEqual({ bytes: new Uint8Array([1]) })
    expect(await second).toEqual({ bytes: new Uint8Array([2]) })
  })

  test('a reply for an unknown save is ignored rather than throwing', async () => {
    await arm(30)

    expect(() => emit('replay:saved', 'never-asked-for', new Uint8Array([1]))).not.toThrow()
  })
})

describe('after a save', () => {
  // Regression: this went through `armReplay`, which skips when the state already says
  // armed — so the buffer stopped at the first save and snapit went on reporting it as
  // running. Instant replay failing silently is the one outcome worse than it being off.
  test('the renderer asking to re-arm puts the buffer back on', async () => {
    await arm(30)
    sent.length = 0

    emit('replay:rearm')
    await vi.waitFor(() => expect(sent.some((s) => s.channel === 'replay:arm')).toBe(true))
    emit('replay:armed', true)

    expect(replayState()).toEqual({ status: 'armed', seconds: 30 })
  })

  test('re-arm after disarm does nothing — nothing is wanted any more', async () => {
    await arm(30)
    disarmReplay()
    sent.length = 0

    emit('replay:rearm')

    expect(sent).toEqual([])
    expect(replayState()).toEqual({ status: 'off' })
  })
})

describe('stopping', () => {
  test('destroys the hidden window and reports off', async () => {
    await arm(30)

    stopReplay()

    expect(destroy).toHaveBeenCalled()
    expect(replayState()).toEqual({ status: 'off' })
  })
})

describe('a window that reloads', () => {
  // HMR in development replaces this component, and a crashed renderer is replaced too.
  // Either way the encoder goes with it, while main still believes it is armed — the
  // same stale-state shape as the save bug, reached a different way.
  test('re-arms, instead of reporting a buffer that is not running', async () => {
    await arm(30)
    sent.length = 0

    emit('replay:ready')
    await vi.waitFor(() => expect(sent.some((s) => s.channel === 'replay:arm')).toBe(true))
    emit('replay:armed', true)

    expect(replayState()).toEqual({ status: 'armed', seconds: 30 })
  })

  test('does not double-arm during a normal first arm', async () => {
    // `replay:ready` fires mid-arm every time a window is created; re-arming on it
    // unconditionally would send two.
    await arm(30)

    expect(sent.filter((s) => s.channel === 'replay:arm')).toHaveLength(1)
  })
})
