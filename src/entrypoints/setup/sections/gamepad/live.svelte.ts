import { isReadable, pressedOn, readPads, stickOn, type PadButton } from "$lib/subtitles/gamepad"
import { padName } from "./name"

type Shown = {
  /** The connected pads. `readable` is whether their buttons are known. */
  pads: Array<{ name: string; readable: boolean }>
  pressed: Array<PadButton>
  /** Whether a button is down that does nothing in DaDict, like Select. */
  other: boolean
  /** The right stick, from -1 for up to 1 for down. */
  stick: number
}

const NOTHING: Shown = { pads: [], pressed: [], other: false, stick: 0 }

/** What the connected pads do right now, read the same way subtitles read them. */
export class LivePads {
  shown = $state.raw<Shown>(NOTHING)
  /** The button pressed last, which stays once it is let go. `other` is one that does nothing. */
  last = $state.raw<PadButton | "other">()

  private read = () => {
    const pads = readPads()
    const held = new Set(this.shown.pressed)
    const pressed = [...new Set(pads.flatMap((pad) => [...pressedOn(pad, held)]))]
    const other = pads.some(
      (pad) =>
        isReadable(pad) && pad.buttons.some(({ pressed }) => pressed) && pressedOn(pad, held).size === 0,
    )
    const now: Shown = {
      pads: pads.map((pad) => ({ name: padName(pad.id), readable: isReadable(pad) })),
      pressed,
      other,
      stick: pads.map(stickOn).find((value) => value !== 0) ?? 0,
    }
    // Most frames change nothing.
    if (JSON.stringify(now) === JSON.stringify(this.shown)) {
      return
    }
    const fresh = pressed.find((button) => !this.shown.pressed.includes(button))
    if (pads.length === 0) {
      this.last = undefined
    } else if (fresh !== undefined) {
      this.last = fresh
    } else if (other && !this.shown.other) {
      this.last = "other"
    }
    this.shown = now
  }

  /** Reads them once a frame until the returned function is called. */
  watch = (): (() => void) => {
    let frame: number
    const next = () => {
      this.read()
      frame = requestAnimationFrame(next)
    }
    next()
    return () => cancelAnimationFrame(frame)
  }
}
