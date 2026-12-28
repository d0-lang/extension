/** Subtitles without a pointer: a cursor on a word, jumps between lines, and the video, by keyboard or gamepad. */
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { isTyping } from "../page/hold"
import { plainContent } from "../page/marked"
import type { WordHit } from "../page/pick"
import { isFromUser } from "../page/user-input"
import { openControls } from "../popover/keyboard"
import type { Frame } from "./controller"
import { followPads, hasPads, type PadButton } from "./gamepad"
import { indexShowing, lastStarted } from "./cues"
import { jumpTime, rewindOf, type Jump } from "./jump"
import { steerActionOf } from "./keys"
import { hitOn, type Overlay } from "./overlay"
import { lettersSaid, wordAfter } from "./spoken"

export type SteerAction =
  | { kind: "line"; jump: Jump }
  /** Plays the line again. */
  | { kind: "again" }
  /** Puts the cursor on the word being said. */
  | { kind: "pick" }
  | { kind: "word"; side: "left" | "right" }
  | { kind: "lookUp" }
  /** One step back: from the popover to the word, and from the word to the video. */
  | { kind: "back" }

/** How far the shoulder buttons skip. */
const SKIP_SECONDS = 5

/** How long after hearing a word a viewer presses for it. */
const REACTION_MS = 300

type SteerOptions = {
  /** What is on screen to steer, or `undefined` where the keys and the pad are not ours. */
  shown: () => { frame: Frame; overlay: Overlay } | undefined
  /** `byPad` is whether a gamepad asked for it. */
  lookUp: (hit: WordHit, byPad: boolean) => void
  /** Whether a popover is open or about to be. */
  isOpen: () => boolean
  /** Closes the popover, if any, and plays the video again if it was paused for a word that is no longer picked. */
  close: () => void
  /** Pauses the video until `close`. */
  pause: (video: HTMLVideoElement) => void
  /** Leaves a video paused for a word as it is, so `close` does not play it. */
  leavePaused: () => void
}

const isShown = (word: HTMLElement): boolean => word.getClientRects().length > 0

/** The words that show, in reading order, with the line before's first. */
const wordsIn = (overlay: Overlay): Array<HTMLElement> =>
  [...overlay.element.querySelectorAll<HTMLElement>("[data-word]")].filter(isShown)

/**
 * The word being said, as well as it can be told. While the video plays that is the one a moment ago, which can be in
 * the line before. On a paused video nothing was said since.
 */
const spokenWord = ({ frame, overlay }: { frame: Frame; overlay: Overlay }): HTMLElement | undefined => {
  const { video, track, shiftMs = 0 } = frame
  const ms = video.currentTime * 1000 - shiftMs
  const heardMs = video.paused ? ms : ms - REACTION_MS * video.playbackRate
  const showing = indexShowing(track.cues, ms)
  const cue = showing === undefined ? undefined : track.cues[showing]
  if (showing === undefined || cue === undefined) {
    return undefined
  }
  const isBefore =
    overlay.element.querySelector("[data-previous]") !== null && lastStarted(track.cues, heardMs) < showing
  const heard = isBefore ? (track.cues[showing - 1] ?? cue) : cue
  const parts = [
    ...overlay.element.querySelectorAll<HTMLElement>(
      `[data-cue]${isBefore ? "[data-previous]" : ":not([data-previous])"} [data-line] > *`,
    ),
  ].map((element) => ({
    element,
    text: plainContent(element),
    word: element.dataset.word !== undefined,
  }))
  const said = wordAfter(parts, lettersSaid(heard, heardMs))?.element
  // Of the line before only the last row shows, and a word above it is nearest to that row's first.
  return said === undefined || isShown(said)
    ? said
    : parts.find(({ element, word }) => word && isShown(element))?.element
}

/** What a key belongs to while it has the focus, like Enter to a button. */
const CONTROL = "button, a[href], select, summary, [role=button]"

/** Whether `event` is Enter on a control, which presses it. */
const pressesControl = ({ code, target }: KeyboardEvent): boolean =>
  (code === "Enter" || code === "NumpadEnter") &&
  target instanceof Element &&
  target.closest(CONTROL) !== null

/** Whether a menu is open in `player`, ours or the player's own, which then has the keys. */
const hasMenu = (player: HTMLElement): boolean =>
  [...player.querySelectorAll("[role=menu]")].some((menu) => menu.checkVisibility())

const isRightToLeft = (word: HTMLElement): boolean => getComputedStyle(word).direction === "rtl"

export const createSteering = (
  ctx: ContentScriptContext,
  { shown, lookUp, isOpen, close, pause, leavePaused }: SteerOptions,
) => {
  let cursor: HTMLElement | undefined

  const point = (word: HTMLElement | undefined) => {
    cursor?.removeAttribute("data-cursor")
    word?.setAttribute("data-cursor", "")
    cursor = word
  }

  /** Lets go of the word and the popover, with the video left as it is. */
  const letGo = () => {
    leavePaused()
    if (cursor !== undefined || isOpen()) {
      point(undefined)
      close()
    }
  }

  const pointAt = (word: HTMLElement | undefined): boolean => {
    const now = shown()
    if (now === undefined || word === undefined) {
      return false
    }
    // A button clicked before, like CC, would keep Enter from the word.
    if (cursor === undefined && document.activeElement?.matches(CONTROL) === true) {
      ;(document.activeElement as HTMLElement).blur()
    }
    // Before the popover closes, which would play the video without a word picked.
    point(word)
    pause(now.frame.video)
    now.overlay.hold(true)
    if (isOpen()) {
      close()
    }
    return true
  }

  const stepWord = (side: "left" | "right"): boolean => {
    const now = shown()
    if (now === undefined) {
      return false
    }
    if (cursor === undefined) {
      return pointAt(spokenWord(now))
    }
    const words = wordsIn(now.overlay)
    const forward = (side === "right") !== isRightToLeft(cursor)
    // At either end the cursor stays, and so does the key.
    return pointAt(words[words.indexOf(cursor) + (forward ? 1 : -1)] ?? cursor)
  }

  const seek = (video: HTMLVideoElement, seconds: number) => {
    letGo()
    video.currentTime = Math.max(0, seconds)
  }

  /** False when there is no such line. */
  const jumpTo = (jump: Jump): boolean => {
    const now = shown()
    if (now === undefined) {
      return false
    }
    const { video, track, shiftMs = 0 } = now.frame
    const start = jumpTime(track.cues, video.currentTime * 1000 - shiftMs, jump)
    if (start === undefined) {
      return false
    }
    seek(video, (start + shiftMs) / 1000)
    return true
  }

  const play = (video: HTMLVideoElement) => {
    letGo()
    void video.play().catch(() => {})
  }

  const togglePlay = (video: HTMLVideoElement) => {
    if (video.paused) {
      play(video)
    } else {
      video.pause()
    }
  }

  /** False when there is nothing to do, so a key reaches the page. */
  const act = (action: SteerAction, byPad = false): boolean => {
    switch (action.kind) {
      case "line":
        return jumpTo(action.jump)
      case "again": {
        const video = shown()?.frame.video
        if (video === undefined || !jumpTo(0)) {
          return false
        }
        if (video.paused) {
          play(video)
        }
        return true
      }
      case "pick": {
        const now = shown()
        return now !== undefined && pointAt(spokenWord(now))
      }
      case "word":
        return stepWord(action.side)
      case "lookUp": {
        const hit = shown() === undefined || cursor === undefined || isOpen() ? undefined : hitOn(cursor)
        if (hit !== undefined) {
          lookUp(hit, byPad)
        }
        return hit !== undefined
      }
      case "back":
        if (isOpen()) {
          close()
          return true
        }
        if (cursor === undefined) {
          return false
        }
        point(undefined)
        close()
        return true
    }
  }

  const press = (button: PadButton) => {
    const now = shown()
    if (now === undefined) {
      return
    }
    const { video, track, shiftMs = 0 } = now.frame
    switch (button) {
      case "left":
      case "right":
        act({ kind: "word", side: button })
        break
      case "up":
        jumpTo(video.paused ? -1 : rewindOf(track.cues, video.currentTime * 1000 - shiftMs))
        break
      case "down":
        jumpTo(1)
        break
      case "a":
        if (!isOpen() && !act({ kind: "lookUp" }, true)) {
          togglePlay(video)
        }
        break
      case "b":
        // A tag's explanation goes first, and the popover it is in with the next press.
        if (openControls()?.closeTag() !== true) {
          act({ kind: "back" })
        }
        break
      case "start":
        togglePlay(video)
        break
      case "lb":
      case "rb": {
        const step = button === "rb" ? 1 : -1
        // Never skips from an open popover, where a word without parts would lose its place.
        if (isOpen()) {
          openControls()?.stepSegment(step)
        } else {
          seek(video, video.currentTime + step * SKIP_SECONDS)
        }
        break
      }
      case "stickLeft":
      case "stickRight":
        openControls()?.stepLanguage(button === "stickRight" ? 1 : -1)
        break
      case "rightStickLeft":
      case "rightStickRight":
        openControls()?.stepTag(button === "rightStickRight" ? 1 : -1)
        break
      case "x":
      case "lt":
        openControls()?.play()
        break
      case "y":
      case "rt":
        openControls()?.keep()
        break
    }
  }

  ctx.addEventListener(
    window,
    "keydown",
    (event) => {
      const player = shown()?.frame.player
      // A page could make up a key, and have a word it wants looked up sent to the user's servers.
      if (player === undefined || !isFromUser(event) || pressesControl(event) || hasMenu(player)) {
        return
      }
      const action = steerActionOf(event, { picking: cursor !== undefined, open: isOpen() })
      if (action !== undefined && !isTyping() && act(action)) {
        // Pages bind single letters too, and the arrows skip.
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    },
    { capture: true },
  )

  const readPads = followPads({ press, scroll: (amount, ms) => openControls()?.scroll(amount, ms) })
  // A pad shows up with the first press on it, so a page without one does not look for it.
  let hasPad = hasPads()
  ctx.addEventListener(window, "gamepadconnected", () => {
    hasPad = true
  })

  return {
    /** Whether the cursor is on a word. */
    isPicking: (): boolean => cursor !== undefined,
    /** Takes the cursor away, like when a word is clicked. */
    drop: () => point(undefined),
    /**
     * Reads the pad, and lets go of a word that left the screen, or whose video plays on by other means. Once a frame.
     * A video paused for a word that left stays paused, as the viewer went elsewhere.
     */
    follow: (now: number) => {
      if (
        cursor !== undefined &&
        // None for a word that is hidden or no longer in the page.
        (cursor.getClientRects().length === 0 || shown()?.frame.video.paused !== true)
      ) {
        letGo()
      }
      if (hasPad) {
        readPads(now)
      }
    },
  }
}
