/** The hand of cards on the ready screen: which cards show, how they fan, and how one leaves for Anki. */

/** More would not read as cards, and a full hand says enough. */
const MOST = 5
const SPREAD_DEG = 13

/** The cards to show of `count`, by their place in the pile. The last lies on top, and is the next to go. */
export const inHand = (count: number): Array<number> => {
  const shown = Math.min(count, MOST)
  return Array.from({ length: shown }, (_, index) => count - shown + index)
}

/** How far the card at `index` of `shown` leans, in degrees, with the hand standing upright. */
export const lean = (index: number, shown: number): number => (index - (shown - 1) / 2) * SPREAD_DEG

const TOSS_MS = 360
/** Anki can take a whole hand at once, where cards leaving together would not read as one each. */
const APART_MS = 50
const MOST_WAIT_MS = APART_MS * (MOST - 1)

/** How long a card leaving at `now` waits, when the one before it leaves at `before`. A long pile does not fall behind. */
export const tossWait = (now: number, before: number): number =>
  Math.min(Math.max(before + APART_MS - now, 0), MOST_WAIT_MS)

/**
 * Off to Anki after `wait` ms: `card` crouches, then shoots up and straightens, as a card sent from the review page
 * does. Returns how long it takes, the wait included.
 */
export const toss = (card: HTMLElement, wait = 0): number => {
  const degrees = Number(card.dataset.lean)
  card.dataset.tossed = ""
  card.animate(
    [
      { transform: `rotate(${degrees}deg)`, opacity: 1, easing: "ease-out" },
      {
        transform: `rotate(${degrees * 0.8}deg) translateY(5px) scale(1.04, 0.95)`,
        opacity: 1,
        offset: 0.22,
        easing: "cubic-bezier(0.4, 0, 0.8, 0.6)",
      },
      { transform: `rotate(${degrees * 0.25}deg) translateY(-110px) scale(0.95, 1.05)`, opacity: 0 },
    ],
    { delay: wait, duration: TOSS_MS, fill: "forwards" },
  )
  return wait + TOSS_MS
}

/** Tosses the cards still in `hand`. Returns how long until the last one, or one tossed before, is gone. */
export const emptyHand = (hand: HTMLElement): number => {
  hand.querySelectorAll<HTMLElement>("[data-lean]:not([data-tossed])").forEach((card) => toss(card))
  const left = hand
    .getAnimations({ subtree: true })
    .map(({ effect, currentTime }) => Number(effect?.getComputedTiming().endTime) - Number(currentTime))
  return Math.max(0, ...left)
}
