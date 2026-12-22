/** The popover's small motions. It opens all the time, so each is short, and none delays what it moves. */

/** Fast off the mark and slow to settle, so what moves can be read almost at once. */
const EASING = "cubic-bezier(0.2, 0.8, 0.3, 1)"
const SLIDE_MS = 150
const SLIDE_PX = 14
const GLIDE_MS = 180
const DIP_MS = 200

const still = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches

export type Side = "left" | "right"

/** The side the item at `to` comes in from, as it lies in a row where the one at `from` was shown. */
export const sideOf = (from: number, to: number): Side | undefined =>
  from === to || from < 0 || to < 0 ? undefined : to > from ? "right" : "left"

/** Slides `content` into place from `side`. Without one it is just there. */
export const slideIn = (content: Element, side: Side | undefined) => {
  if (side === undefined || still()) {
    return
  }
  content.animate(
    [
      {
        transform: `translateX(${side === "right" ? SLIDE_PX : -SLIDE_PX}px)`,
        // Cut at the popover's edge, which it would stick out over. The popover cannot clip, for its tooltips.
        clipPath: side === "right" ? `inset(0 ${SLIDE_PX}px 0 0)` : `inset(0 0 0 ${SLIDE_PX}px)`,
        opacity: 0.15,
      },
      { transform: "none", clipPath: "inset(0)", opacity: 1 },
    ],
    { duration: SLIDE_MS, easing: EASING },
  )
}

type Box = { x: number; y: number; width: number }

const boxOf = ({ offsetLeft: x, offsetTop: y, offsetWidth: width }: HTMLElement): Box => ({ x, y, width })

/**
 * Lets the highlight of a row of buttons glide to the next one picked. The active button draws the highlight inside
 * itself, so it needs no measuring at rest. What this returns is an attachment for it.
 */
export const glider = () => {
  let last: { box: Box; glide?: { from: Box; animation: Animation } } | undefined

  /** Where the highlight is, as a pick can come before the last glide has ended. */
  const now = (): Box | undefined => {
    const progress = last?.glide?.animation.effect?.getComputedTiming().progress
    if (last?.glide === undefined || progress === null || progress === undefined) {
      return last?.box
    }
    const { from } = last.glide
    const along = (key: keyof Box) => from[key] + (last!.box[key] - from[key]) * progress
    return { x: along("x"), y: along("y"), width: along("width") }
  }

  return (highlight: HTMLElement) => {
    const button = highlight.parentElement
    if (button === null) {
      return
    }
    const from = now()
    const box = boxOf(button)
    last = { box }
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
    last = { box, glide: { from, animation } }
  }
}

/** Sinks `keycap` for a moment, as its key is pressed. */
export const dip = (keycap: Element | null | undefined) => {
  if (keycap === null || keycap === undefined || still()) {
    return
  }
  const down = { translate: "0 1px", borderBottomWidth: "1px", color: "var(--foreground)" }
  // The end is left out, so it comes back up to how it looks, which is still down under the pointer.
  keycap.animate([down, { ...down, offset: 0.4, easing: "ease-out" }, {}], { duration: DIP_MS })
}
