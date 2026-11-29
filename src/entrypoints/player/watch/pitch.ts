/**
 * Voices at their own pitch when the speed is not the usual one, by Signalsmith Stretch, which sounds smoother than
 * the browser's own correction. The browser's stays whenever the library cannot start.
 */
import { openStretch } from "./stretch"
import { USUAL_SPEED } from "./speed.svelte"

/** The video's sound, going through the library at the speeds that need it. */
export type Corrected = { follow: (speed: number) => void; close: () => void }

export class PitchCorrection {
  #speed = USUAL_SPEED
  #opening: Promise<Corrected | undefined> | undefined
  #closed = new AbortController()

  constructor(
    private video: HTMLVideoElement,
    private open = openStretch,
  ) {}

  /** Keeps the voices right at `speed`. Nothing is loaded before a speed that needs it. */
  async follow(speed: number) {
    this.#speed = speed
    if (speed !== USUAL_SPEED) {
      this.#opening ??= this.open(this.video, this.#closed.signal).catch((error: unknown) => {
        if (!this.#closed.signal.aborted) {
          console.warn("Could not start the pitch correction, so the browser's stays", error)
        }
        return undefined
      })
    }
    const corrected = await this.#opening
    if (!this.#closed.signal.aborted) {
      // The speed by now, which may have changed while the library loaded.
      corrected?.follow(this.#speed)
    }
  }

  close() {
    this.#closed.abort()
    void this.#opening?.then((corrected) => corrected?.close())
  }
}
