import { useEffect, useRef, type ReactElement } from 'react'
import { createRetroEncoder } from '@renderer/features/record/retroEncoder'
import type { Mp4Encoder } from '@renderer/features/record/mp4Encoder'

/**
 * The rolling buffer behind "save the last thirty seconds".
 *
 * `ROADMAP.md` has called this the one capture feature Jam has and snapit does not since
 * M1.2, and was precise about why: *"the retro buffer cannot be armed in the background.
 * What shipped trims a recording you started; instant replay means buffering with no
 * session at all. A posture change, not an encoder problem — the encoder is ready."* This
 * is the posture change. `createRetroEncoder` is used exactly as a normal recording uses
 * it; the difference is that nobody pressed Record.
 *
 * It lives in a hidden window of its own rather than in the capture overlay. The overlay
 * is transparent, click-through and shown and hidden constantly — a buffer that has to
 * survive all of that would be a buffer that occasionally does not. This window has one
 * job and never appears.
 *
 * **Three things are deliberately cheap**, because this runs for hours rather than
 * minutes and the cost is paid by somebody who is not thinking about snapit at all:
 *
 * - **Half the frame rate of a real recording.** Instant replay is evidence that
 *   something happened, not a demo; ten frames a second reads fine and costs half as much.
 * - **Downscaled.** A retina display encoded at native size is most of the cost for none
 *   of the legibility at this frame rate.
 * - **No audio.** A microphone open permanently is a different product, and one nobody
 *   asked for. A recording made *after* the fact can still have narration.
 */

/** Frames a second. Half a normal recording's floor, and enough to see what happened. */
const REPLAY_FPS = 10

/** Longest edge. A 4K display buffered at native size is cost without legibility. */
const MAX_EDGE = 1280

type Pending = { encoder: Mp4Encoder; startPerfMs: number }

export function InstantReplay(): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pending = useRef<Pending | null>(null)

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | undefined
    const video = document.createElement('video')

    const stop = (): void => {
      if (timer) clearInterval(timer)
      timer = undefined
      pending.current?.encoder.abort()
      pending.current = null
      stream?.getTracks().forEach((t) => t.stop())
      stream = null
    }

    const arm = async (sourceId: string, seconds: number): Promise<void> => {
      stop()
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          // The constraint shape Electron's desktopCapturer sources are redeemed with.
          mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId }
        }
      } as MediaStreamConstraints)
      if (cancelled) return stop()

      video.srcObject = stream
      video.muted = true
      await video.play()

      const scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth, video.videoHeight))
      // Even dimensions: an odd width is rejected by the encoder's chroma subsampling.
      const width = Math.max(2, Math.round((video.videoWidth * scale) / 2) * 2)
      const height = Math.max(2, Math.round((video.videoHeight * scale) / 2) * 2)

      const canvas = canvasRef.current
      if (!canvas) return
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')

      const startPerfMs = performance.now()
      const encoder = await createRetroEncoder({
        canvas,
        width,
        height,
        fps: REPLAY_FPS,
        audioTrack: null,
        window: seconds,
        startPerfMs
      })
      if (cancelled) return encoder.abort()
      pending.current = { encoder, startPerfMs }

      timer = setInterval(() => {
        const live = pending.current
        if (!live) return
        ctx?.drawImage(video, 0, 0, width, height)
        // Awaiting would let a slow frame stall the interval; the encoder queues.
        void live.encoder.addFrame((performance.now() - live.startPerfMs) / 1000)
      }, 1000 / REPLAY_FPS)

      window.snapit.replayArmed(true)
    }

    const offArm = window.snapit.onReplayArm(({ sourceId, seconds }) => {
      void arm(sourceId, seconds).catch((err: unknown) => {
        // Most likely Screen Recording was refused. Reported rather than retried: the
        // buffer silently not running is the failure this feature cannot afford.
        window.snapit.replayFailed(err instanceof Error ? err.message : String(err))
        stop()
      })
    })

    const offDisarm = window.snapit.onReplayDisarm(() => {
      stop()
      window.snapit.replayArmed(false)
    })

    /**
     * Hand over what the buffer holds, then start a fresh one.
     *
     * Restarted rather than resumed because `finish()` muxes and closes the encoder.
     * The gap is one frame interval, which is the honest cost of saving a replay.
     */
    const offSave = window.snapit.onReplaySave(async (requestId) => {
      const live = pending.current
      if (!live) {
        window.snapit.replaySaved(requestId, null)
        return
      }
      if (timer) clearInterval(timer)
      pending.current = null
      try {
        const bytes = await live.encoder.finish()
        window.snapit.replaySaved(requestId, bytes)
      } catch (err) {
        window.snapit.replayFailed(err instanceof Error ? err.message : String(err))
        window.snapit.replaySaved(requestId, null)
      }
      window.snapit.replayRearm()
    })

    window.snapit.replayReady()

    return () => {
      cancelled = true
      offArm()
      offDisarm()
      offSave()
      stop()
    }
  }, [])

  // Never shown. The canvas is the encoder's input surface and nothing more.
  return <canvas ref={canvasRef} style={{ display: 'none' }} />
}
