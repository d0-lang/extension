/** The popover's small motions. It opens all the time, so each is short, and none delays what it moves. */

/** Fast off the mark and slow to settle, so what moves can be read almost at once. */
const EASING = "cubic-bezier(0.2, 0.8, 0.3, 1)"
const SLIDE_MS = 150
const SLIDE_PX = 14
const GLIDE_MS = 180
const DIP_MS = 80

const still = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches

export type Side = "left" | "right"

/** The side the item at `to` comes in from, as it lies in a row where the one at `from` was shown. */
export const sideOf = (from: number, to: number): Side | undefined =>
  from === to || from < 0 || to < 0 ? undefined : to > from ? "right" : "left"

/** Slides `content`, which has to be `relative`, into place from `side`. Without one it is just there. */
export const slideIn = (content: Element, side: Side | undefined) => {
  if (side === undefined || still()) {
    return
  }
  content.animate(slideFrames(side, devicePixelRatio), SLIDE_MS)
  content.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: SLIDE_MS, easing: EASING })
}

/**
 * Slows to a stop over whole screen pixels. Text between two pixels is blurry, and a slide spends half its time on its
 * last one, so it would come into focus only as it ends.
 */
const slideFrames = (side: Side, pixelRatio: number): Array<Keyframe> => {
  const pixels = Math.max(1, Math.round(SLIDE_PX * pixelRatio))
  const at = (left: number): Keyframe => {
    const x = left / pixelRatio
    return {
      // Not a transform, which would move the origin of the fixed tooltips inside.
      left: `${side === "right" ? x : -x}px`,
      // Cut at the popover's edge, which it would stick out over. The other sides stay open for tooltips.
      clipPath:
        side === "right" ? `inset(-100vh ${x}px -100vh -100vw)` : `inset(-100vh -100vw -100vh ${x}px)`,
    }
  }
  const steps = Array.from({ length: pixels + 1 }, (_, moved) => {
    const left = pixels - moved
    // When a cubic ease-out is nearer to this pixel than to the one before.
    const offset = moved === 0 ? 0 : 1 - Math.cbrt((left + 0.5) / pixels)
    return { ...at(left), offset, easing: "step-end" }
  })
  return [...steps, { ...at(0), offset: 1 }]
}

type Box = { x: number; y: number; width: number }

const boxOf = ({ offsetLeft: x, offsetTop: y, offsetWidth: width }: HTMLElement): Box => ({ x, y, width })

/**
 * Lets the highlight of a row of buttons glide to the next one picked. The active button draws the highlight inside
 * itself, so it needs no measuring at rest. What this returns is an attachment for it.
 */
export const glider = () => {
  let last: { button: HTMLElement; box: Box; glide?: { from: Box; animation: Animation } } | undefined

  /** Where the highlight is, as a pick can come before the last glide has ended. */
  const now = (): Box | undefined => {
    if (last === undefined) {
      return undefined
    }
    // Measured anew, as the row moves when the popover widens.
    const box = last.button.isConnected ? boxOf(last.button) : last.box
    const progress = last.glide?.animation.effect?.getComputedTiming().progress
    if (last.glide === undefined || progress === null || progress === undefined) {
      return box
    }
    const { from } = last.glide
    const to = last.box
    // The glide keeps the distance it set out with, wherever the button is by now.
    const left = (key: keyof Box) => (from[key] - to[key]) * (1 - progress)
    return { x: box.x + left("x"), y: box.y + left("y"), width: to.width + left("width") }
  }

  return (highlight: HTMLElement) => {
    const button = highlight.parentElement
    if (button === null) {
      return
    }
    const from = now()
    const box = boxOf(button)
    last = { button, box }
    if (from === undefined || still()) {
      return
    }
    const animation = highlight.animate(
      [
        {
          transform: `translate(${from.x - box.x}px, ${from.y - box.y}px)`,
          width: `${from.width}px`,
        },
        { transform: "none", width: `${box.width}px` },
      ],
      { duration: GLIDE_MS, easing: EASING },
    )
    last = { button, box, glide: { from, animation } }
  }
}

/** Sinks `keycap` for a moment, as its key is pressed. */
export const dip = (keycap: Element | null | undefined) => {
  if (keycap === null || keycap === undefined || still()) {
    return
  }
  // Down and up in one step each, as a pixel cannot be shown in parts: the edge would snap back at the very end.
  const down = { translate: "0 1px", borderBottomWidth: "1px" }
  keycap.animate([down, down], DIP_MS)
  // The end is left out, so it fades to the colour it has.
  const lit = { color: "var(--foreground)" }
  keycap.animate([lit, { ...lit, offset: 0.4 }, {}], SLIDE_MS)
}

/** Moves a drawn stick's `cap` from the middle, `back` from where it leans, to there, as the real one is pushed. */
export const flick = (cap: Element | null | undefined, back: number) => {
  if (cap === null || cap === undefined || still()) {
    return
  }
  cap.animate([{ translate: `${back}px 0` }, { translate: "0 0" }], { duration: DIP_MS, easing: "ease-out" })
  const lit = { color: "var(--foreground)" }
  cap.animate([lit, { ...lit, offset: 0.4 }, {}], SLIDE_MS)
}
