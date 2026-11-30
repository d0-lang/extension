/** The finale's jump: the last card takes off for Anki and leaves room for the circle. */

import { CARD, drawCard } from "./card"
import { blast, ground, rush } from "./lines"
import { at, bezier, tween, type Shape } from "./tween"

/** Where the card stands and the circle draws, as a share of the stage's height from its top. */
export const MIDDLE = 0.42

/** Squashed low and wide, ready to jump. */
const CROUCH: Shape = [124, 70, 104]
/** Stretched a little, narrower on top, while it flies. */
const FLY: Shape = [92, 84, 146]

/**
 * Plays the jump on `stage`. The card shows up crouched on a line and shakes. It blasts off: the view jolts, lines fly
 * out from under it, the ground is thrown away, and the speed lines are at their fastest at once, slowing as the view
 * catches up. It holds there rumbling while the world rushes past, then shoots off the top. Resolves true as it shoots
 * off, when the circle should start, or false if `signal` stopped it first.
 */
export const jump = async (stage: HTMLElement, signal: AbortSignal): Promise<boolean> => {
  const foot = { x: stage.clientWidth / 2, y: stage.clientHeight * MIDDLE + CARD.height / 2 }
  let rumble = 0
  // A fast hum rather than random jitter, which reads as noise.
  const hum = (rate: number) => {
    const now = performance.now()
    return rumble * (Math.sin(now * 0.11 * rate) * 0.6 + Math.sin(now * 0.23 * rate) * 0.4)
  }
  const card = drawCard(stage, foot, () => ({ x: hum(1), y: hum(1.3) / 2 }))
  signal.addEventListener("abort", card.remove)
  const takeOff = ground(stage, foot.x, foot.y)

  const crouched = await tween(
    [
      at(0, [70, 50, 60], 0, 0, 0, bezier(0.2, 0.8, 0.3, 1)),
      at(0.4, CROUCH, 0, 0),
      at(0.52, CROUCH, 5, 0),
      at(0.64, CROUCH, -5, 0),
      at(0.76, CROUCH, 5, 0),
      at(0.88, CROUCH, -4, 0),
      at(1, CROUCH, 0, 0),
    ],
    420,
    card.draw,
    signal,
  )
  if (!crouched) {
    return false
  }

  const fall = takeOff()
  blast(stage, foot.x, foot.y)
  const stopRush = rush(stage, foot.x, foot.y, fall, signal)
  stage.animate(
    [
      { transform: "translate(0, 4px)" },
      { transform: "translate(-3px, -2px)" },
      { transform: "translate(2px, 2px)" },
      { transform: "none" },
    ],
    { duration: 180 },
  )
  // Explosive: it leaves at its fastest, stretched thin, and slows into place as the view catches up.
  const flown = await tween(
    [
      at(0, CROUCH, 0, 0, 1, bezier(0.05, 0.9, 0.2, 1)),
      at(0.3, [78, 70, 196], 0, -95, 1, bezier(0.3, 0.4, 0.3, 1)),
      at(1, FLY, 0, -120),
    ],
    420,
    card.draw,
    signal,
  )
  if (!flown) {
    return false
  }

  rumble = 1.6
  if (!(await tween([at(0, FLY, 0, -120), at(1, FLY, 0, -126)], 220, card.draw, signal))) {
    return false
  }
  rumble = 0

  // Until its bottom edge is well above the stage.
  const gone = -(foot.y + CARD.height * 0.8 + 40)
  void tween(
    [at(0, FLY, 0, -126, 1, bezier(0.5, 0, 0.9, 0.6)), at(1, [88, 80, 156], 0, gone)],
    320,
    card.draw,
    signal,
  ).then(card.remove)
  setTimeout(stopRush, 130)
  return true
}
