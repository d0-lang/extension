/** The hand of cards on the ready screen: how many show, how they fan, and how one leaves for Anki. */
import { quadIn } from "svelte/easing"

/** More would not read as cards, and each one that leaves takes time. */
const MOST = 5
const SPREAD_DEG = 13

/**
 * How many cards to show with `left` of `count` still to go. A big pile is shown as a full hand too, whose cards each
 * stand for a share of it, so sending a hundred takes no more flights than sending five.
 */
export const inHand = (left: number, count: number): number =>
  count === 0 ? 0 : Math.ceil((Math.min(count, MOST) * left) / count)

/** How far the card at `index` of `shown` leans, in degrees, with the hand standing upright. */
export const lean = (index: number, shown: number): number => (index - (shown - 1) / 2) * SPREAD_DEG

const TOSS_MS = 220
/** Anki can take a whole hand at once, where cards leaving together would not read as one each. */
const APART_MS = 35
const MOST_WAIT_MS = APART_MS * (MOST - 1)

/** How long a card leaving at `now` waits, when the one before it leaves at `before`. */
export const tossWait = (now: number, before: number): number =>
  Math.min(Math.max(before + APART_MS - now, 0), MOST_WAIT_MS)

/** How long after `now` the card that leaves at `last` is gone. */
export const tossLeft = (now: number, last: number): number => Math.max(last + TOSS_MS - now, 0)

/** How a card leaning by `degrees` looks on its way off to Anki, from 0 to 1: it straightens as it shoots up. */
export const flight = (degrees: number, gone: number) => ({
  transform: `rotate(${degrees * (1 - 0.75 * gone)}deg) translateY(${-110 * gone}px)`,
  opacity: 1 - gone,
})

/** A Svelte transition for a card to fly off after `wait` ms. */
export const toss = (degrees: number, wait: number) => ({
  delay: wait,
  duration: TOSS_MS,
  easing: quadIn,
  css: (_: number, gone: number) => {
    const { transform, opacity } = flight(degrees, gone)
    return `transform: ${transform}; opacity: ${opacity}`
  },
})
