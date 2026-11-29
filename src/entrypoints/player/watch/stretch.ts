/** The video's sound through Signalsmith Stretch, in Web Audio. */
import type { Corrected } from "./pitch"
import { USUAL_SPEED } from "./speed.svelte"

/** How long a slice of sound the library works on at a time. Shorter ones sounded no better. */
const BLOCK_MS = 120

/** What the extension ships the library as: one file that is both the module and its own audio worklet. */
const LIBRARY = "/signalsmith-stretch.js"

type StretchNode = AudioWorkletNode & {
  configure: (config: { blockMs: number; intervalMs: number }) => Promise<unknown>
  schedule: (change: { active: boolean; semitones: number; tonalityHz: number }) => Promise<unknown>
}

type Create = {
  (context: AudioContext, options: AudioWorkletNodeOptions): Promise<StretchNode>
  /** Where the worklet loads from. Unset, the library makes a `blob:` one, which an extension page refuses. */
  moduleUrl?: string
}

/** Resolves once `context` runs, which a browser may hold back until the viewer has done something on the page. */
const running = (context: AudioContext, video: HTMLVideoElement, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const done = new AbortController()
    const check = () => {
      if (context.state === "running") {
        done.abort()
        resolve()
      }
    }
    const resume = () => void context.resume().then(check, () => {})
    signal.addEventListener(
      "abort",
      () => {
        done.abort()
        reject(signal.reason)
      },
      { signal: done.signal },
    )
    video.addEventListener("play", resume, { signal: done.signal })
    window.addEventListener("pointerdown", resume, { signal: done.signal })
    window.addEventListener("keydown", resume, { signal: done.signal })
    resume()
  })

/** Takes over `video`'s sound, for good: an element routed through Web Audio cannot be given back. */
export const openStretch = async (video: HTMLVideoElement, signal: AbortSignal): Promise<Corrected> => {
  const context = new AudioContext()
  try {
    // Not before it runs, as a video routed through a context that does not is silent.
    await running(context, video, signal)
    const url = new URL(LIBRARY, location.href).href
    const { default: create } = (await import(/* @vite-ignore */ url)) as { default: Create }
    create.moduleUrl = url
    const stretch = await create(context, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      // Mixed down to stereo first, or a surround track's voices, in its centre channel, would be dropped.
      channelCount: 2,
      channelCountMode: "explicit",
    })
    await stretch.configure({ blockMs: BLOCK_MS, intervalMs: BLOCK_MS / 4 })
    signal.throwIfAborted()
    // So a surround setup keeps its channels at the usual speed.
    context.destination.channelCount = context.destination.maxChannelCount
    // Last, as from here on the video is heard only through the context.
    const source = context.createMediaElementSource(video)
    source.connect(context.destination)
    let through = false
    let failed = false

    const route = (corrected: boolean) => {
      if (corrected !== through) {
        through = corrected
        source.disconnect()
        stretch.disconnect()
        if (corrected) {
          source.connect(stretch).connect(context.destination)
        } else {
          source.connect(context.destination)
        }
      }
    }
    const resume = () => void context.resume().catch(() => {})
    video.addEventListener("play", resume)
    stretch.onprocessorerror = () => {
      failed = true
      video.preservesPitch = true
      route(false)
    }

    return {
      follow: (speed) => {
        if (failed) {
          return
        }
        const corrected = speed !== USUAL_SPEED
        // The browser then only slows the sound, and the library brings its pitch back.
        video.preservesPitch = !corrected
        if (corrected) {
          // A `tonalityHz` of 0 moves every frequency alike, as the browser moved them.
          void stretch.schedule({ active: true, semitones: -12 * Math.log2(speed), tonalityHz: 0 })
        }
        route(corrected)
      },
      close: () => {
        video.removeEventListener("play", resume)
        void context.close().catch(() => {})
      },
    }
  } catch (error) {
    void context.close().catch(() => {})
    throw error
  }
}
