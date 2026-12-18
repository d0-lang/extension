/** How a word's card leaves the review page as it is sent or dropped, and how the next one comes in. */

import type { Leave } from "./review.svelte"

const LEAVE_MS = 300
const ARRIVE_MS = 400
const ARRIVE_EASING = "cubic-bezier(0.25, 0.8, 0.35, 1)"
/** How long the review page takes to clear once its last word has left. */
export const PAGE_LEAVE_MS = 380

/** Sent: it crouches and shoots up, like the Send button's card. Dropped: it winds up and is flicked off to the right. */
const LEAVE: Record<Leave, Array<Keyframe>> = {
  send: [
    { transform: "none", opacity: 1, easing: "ease-out" },
    {
      transform: "translateY(3px) scale(1.01, 0.985)",
      offset: 0.2,
      easing: "cubic-bezier(0.4, 0, 0.8, 0.6)",
    },
    { transform: "translateY(-40px) rotate(-1.5deg)", opacity: 0 },
  ],
  drop: [
    { transform: "none", opacity: 1, easing: "ease-out" },
    { transform: "translateX(-6px) rotate(-0.6deg)", offset: 0.18, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
    { transform: "translate(90px, 14px) rotate(5deg)", opacity: 0 },
  ],
}

/** After a send the next card swings up from below. After a drop it was the card underneath, and surfaces. */
const ARRIVE: Record<Leave, Array<Keyframe>> = {
  send: [
    { transform: "translateY(24px) rotate(2deg)", opacity: 0 },
    { transform: "translateY(-3px) rotate(-0.4deg)", opacity: 1, offset: 0.65 },
    { transform: "none", opacity: 1 },
  ],
  drop: [
    { transform: "scale(0.96)", opacity: 0 },
    { transform: "none", opacity: 1 },
  ],
}

/** A Svelte `out:` transition: `card` leaves the way its word went. With no `how` it goes at once. */
export const leaveCard = (card: HTMLElement, how: Leave | undefined) => {
  if (how === undefined) {
    return { duration: 0 }
  }
  card.animate(LEAVE[how], { duration: LEAVE_MS, fill: "forwards" })
  return { duration: LEAVE_MS }
}

/**
 * A Svelte `in:` transition: `card` comes in once the card before it has left, with no glide of the box around them,
 * for a page whose buttons do not sit under the card.
 */
export const arriveInPlace = (card: HTMLElement, how: Leave | undefined) => {
  if (how === undefined) {
    return { duration: 0 }
  }
  card.animate(ARRIVE[how], {
    delay: LEAVE_MS,
    duration: ARRIVE_MS,
    easing: ARRIVE_EASING,
    fill: "backwards",
  })
  return { duration: LEAVE_MS + ARRIVE_MS }
}

/**
 * A Svelte `in:` transition: `card` comes in once `before` has left. Their box keeps the height of `before` until then,
 * and then grows or shrinks to the new card, so the buttons under it glide instead of jumping. With no `how` it shows
 * at once.
 */
export const arriveCard = (card: HTMLElement, before: HTMLElement, how: Leave | undefined) => {
  const box = card.parentElement
  if (box === null) {
    return { duration: 0 }
  }
  // A glide cut short by the next word goes on from the height it reached.
  const gliding = box.getAnimations()
  const from = gliding.length > 0 ? box.offsetHeight : before.offsetHeight
  for (const running of gliding) {
    running.cancel()
  }
  box.style.removeProperty("clip-path")
  if (how === undefined) {
    return { duration: 0 }
  }
  const timing = { delay: LEAVE_MS, duration: ARRIVE_MS, easing: ARRIVE_EASING, fill: "backwards" } as const
  card.animate(ARRIVE[how], timing)
  // Clipped below only, as the card leaving goes up or to the side.
  box.style.clipPath = "inset(-100vh -100vw 0)"
  box.animate([{ height: `${from}px` }, { height: `${card.offsetHeight}px` }], timing).onfinish = () =>
    box.style.removeProperty("clip-path")
  return { duration: LEAVE_MS + ARRIVE_MS }
}

/** The word's card on `page`, if `left` names one. The card before it may still be leaving in the same cell. */
const leftCard = (page: HTMLElement, left: { id: string } | undefined) => {
  const card = left === undefined ? null : page.querySelector(`[data-seed="${CSS.escape(left.id)}"]`)
  return card instanceof HTMLElement ? card : undefined
}

/** The card goes the way its word went, and everything beside it, or beside a box it is in, fades. */
const clearAround = (page: HTMLElement, card: HTMLElement, how: Leave) => {
  const playing = [card.animate(LEAVE[how], { duration: LEAVE_MS, fill: "forwards" })]
  for (
    let inner: Element = card;
    inner !== page && inner.parentElement !== null;
    inner = inner.parentElement
  ) {
    for (const beside of inner.parentElement.children) {
      if (beside !== inner) {
        playing.push(
          beside.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, delay: 100, fill: "forwards" }),
        )
      }
    }
  }
  return playing
}

/**
 * A Svelte `out:` transition: `page` clears as its last word leaves. The word's card goes the way `left` says, as any
 * other does, and everything around it fades. If `left` names no card on the page, it goes at once.
 *
 * Svelte keeps what this returns for the page's next clear, if this one is cut short, so `left` is read again as each
 * clear starts. A card gone by then fades with the page.
 */
export const leavePage = (page: HTMLElement, left: () => { id: string; how: Leave } | undefined) => {
  if (leftCard(page, left()) === undefined) {
    return { duration: 0 }
  }
  let playing: Array<Animation> = []
  const start = () => {
    const now = left()
    const card = leftCard(page, now)
    playing =
      now === undefined || card === undefined
        ? [page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PAGE_LEAVE_MS, fill: "forwards" })]
        : clearAround(page, card, now.how)
    for (const animation of playing) {
      animation.pause()
    }
  }
  return {
    duration: PAGE_LEAVE_MS,
    // Svelte plays these, so a page that comes back before the end, as another tab keeps a word, is undone with it.
    tick: (t: number) => {
      if (t === 1) {
        for (const animation of playing) {
          animation.cancel()
        }
        playing = []
        return
      }
      if (playing.length === 0) {
        start()
      }
      for (const animation of playing) {
        animation.currentTime = (1 - t) * PAGE_LEAVE_MS
      }
    },
  }
}
