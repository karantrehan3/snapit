import { useEffect, useState, type CSSProperties, type ReactElement } from 'react'
import type { Settings as SettingsType } from '@preload/index'
import { Button } from '@renderer/components/Button'
import { Field, inputStyle } from '@renderer/components/Field'
import { HotkeyInput } from './HotkeyInput'
import { pageStyle } from './styles'

/**
 * Settings window: edit the capture hotkeys, the default save folder, and whether
 * recordings are saved as bundles.
 * Persisted via the main process (settings.json in userData).
 */
type ReplayStatus = Awaited<ReturnType<typeof window.snapit.replayState>>

export function Settings(): ReactElement {
  const [settings, setSettings] = useState<SettingsType | null>(null)
  const [saved, setSaved] = useState(false)
  const [replay, setReplay] = useState<ReplayStatus>({ status: 'off' })

  useEffect(() => {
    void window.snapit.getSettings().then(setSettings)
  }, [])

  // Polled while this panel is open. A checkbox reading "on" above a buffer that never
  // started — Screen Recording refused, most likely — is exactly the silence instant
  // replay cannot afford, and this is the only place somebody looks for the answer.
  useEffect(() => {
    const read = (): void => {
      void window.snapit.replayState().then(setReplay)
    }
    read()
    const timer = setInterval(read, REPLAY_POLL_MS)
    return () => clearInterval(timer)
  }, [])

  if (!settings) return <div style={pageStyle}>Loading…</div>

  const patch = (p: Partial<SettingsType>): void => {
    setSettings({ ...settings, ...p })
    setSaved(false)
  }

  const browse = async (): Promise<void> => {
    const dir = await window.snapit.browseDir()
    if (dir) patch({ saveDir: dir })
  }

  const save = async (): Promise<void> => {
    await window.snapit.setSettings(settings)
    setSaved(true)
  }

  return (
    <div style={pageStyle}>
      <Field label="Screenshot hotkey">
        <HotkeyInput value={settings.screenshotHotkey} onChange={(v) => patch({ screenshotHotkey: v })} />
      </Field>

      <Field label="Record hotkey">
        <HotkeyInput value={settings.recordHotkey} onChange={(v) => patch({ recordHotkey: v })} />
      </Field>

      <Field label="GIF hotkey">
        <HotkeyInput value={settings.gifHotkey} onChange={(v) => patch({ gifHotkey: v })} />
      </Field>

      <Field
        label="Instant replay"
        hint="snapit keeps the last few seconds of your screen, so a bug you have already hit does not have to happen twice. While it is on, snapit is capturing a display continuously — macOS shows its recording indicator the whole time."
      >
        <label style={checkboxRow}>
          <input
            type="checkbox"
            checked={settings.instantReplay.enabled}
            onChange={(e) =>
              patch({ instantReplay: { ...settings.instantReplay, enabled: e.target.checked } })
            }
          />
          Keep the last
          <select
            style={{ ...inputStyle, width: 'auto', marginLeft: 6 }}
            value={settings.instantReplay.seconds}
            disabled={!settings.instantReplay.enabled}
            onChange={(e) =>
              patch({ instantReplay: { ...settings.instantReplay, seconds: Number(e.target.value) } })
            }
          >
            <option value={30}>30 seconds</option>
            <option value={60}>1 minute</option>
            <option value={180}>3 minutes</option>
          </select>
        </label>
        <ReplayStatusLine state={replay} />
      </Field>

      <Field
        label="Save replay hotkey"
        hint="Writes whatever the buffer is holding. Does nothing while instant replay is off."
      >
        <HotkeyInput value={settings.replayHotkey} onChange={(v) => patch({ replayHotkey: v })} />
      </Field>

      <Field label="Save folder">
        <input readOnly value={settings.saveDir} style={inputStyle} />
        <Button size="sm" onClick={() => void browse()}>
          Browse…
        </Button>
      </Field>

      <Field
        label="Recordings"
        hint="Keeps the recording with a details page you can open in any browser. The video file itself is named exactly as it would be on its own."
      >
        <label style={checkboxRow}>
          <input
            type="checkbox"
            checked={settings.bundleRecordings}
            onChange={(e) => patch({ bundleRecordings: e.target.checked })}
          />
          Save as a report folder
        </label>
      </Field>

      {/* The record bar has these too, but a web capture starts itself and never shows
          one — so this was the only audio setting with nowhere to be changed. */}
      <Field
        label="Audio"
        hint="Used by every recording, including a web app capture, which starts without a setup bar to ask you."
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <label style={checkboxRow}>
            <input
              type="checkbox"
              checked={settings.capture.mic}
              onChange={(e) => patch({ capture: { ...settings.capture, mic: e.target.checked } })}
            />
            Your microphone — narrate the bug while you reproduce it
          </label>
          <label style={checkboxRow}>
            <input
              type="checkbox"
              checked={settings.capture.systemAudio}
              onChange={(e) => patch({ capture: { ...settings.capture, systemAudio: e.target.checked } })}
            />
            System audio — whatever the machine is playing
          </label>
        </div>
      </Field>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 24 }}>
        <Button variant="primary" onClick={() => void save()}>
          Save
        </Button>
        <Button onClick={() => window.close()}>Close</Button>
        {saved && <span style={{ color: 'var(--success)', fontSize: 'var(--t-body)' }}>Saved ✓</span>}
      </div>
    </div>
  )
}

/** How often Settings re-reads whether the buffer is actually running. */
const REPLAY_POLL_MS = 2000

/**
 * What instant replay is really doing, as opposed to what the checkbox says.
 *
 * Silent when it is off, because "off" is what an unticked box already means. The case
 * this exists for is `failed`: the setting saved, the box is ticked, and nothing is
 * being buffered.
 */
function ReplayStatusLine({ state }: { state: ReplayStatus }): ReactElement | null {
  if (state.status === 'off') return null
  if (state.status === 'arming') return <p style={replayNote}>Starting…</p>
  if (state.status === 'failed') {
    return <p style={{ ...replayNote, color: 'var(--danger-ink)' }}>Not running. {state.why}</p>
  }
  const window_ = state.seconds >= 60 ? `${state.seconds / 60} min` : `${state.seconds}s`
  return <p style={replayNote}>Running — keeping the last {window_}.</p>
}

const replayNote: CSSProperties = {
  margin: '6px 0 0',
  fontSize: 'var(--t-small)',
  color: 'var(--ink-2)'
}

const checkboxRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 'var(--t-body)',
  cursor: 'pointer'
}
