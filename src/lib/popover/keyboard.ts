/**
 * Popover keys: W/S scroll, A/D move between the parts of a split word, Z/C move between the footer's languages,
 * E plays the topmost pronunciation in view, Q keeps the topmost entry in view for Anki, B opens the report page.
 * Arrow keys stay the page's, because Alt + Left and Alt + Right are the browser's Back and Forward.
 */
import { isTyping } from "../page/hold"
import { suspendAccessKeys } from "./accesskeys"

// Physical keys, so they stay under the same fingers on any layout.
const segmentSteps: Record<string, 1 | -1> = { KeyA: -1, KeyD: 1 }
// Not Shift + A/D, as Alt + Shift switches the keyboard layout on many systems while Alt is still held.
const languageSteps: Record<string, 1 | -1> = { KeyZ: -1, KeyC: 1 }
const scrollSteps: Record<string, 1 | -1> = { KeyW: -1, KeyS: 1 }
const PLAY_KEY = "KeyE"
const KEEP_KEY = "KeyQ"
const REPORT_KEY = "KeyB"

/** The keep button a real Q or gamepad press is clicking, so its handler can tell that click from one the page made. */
let pressedKeep: EventTarget | undefined

/**
 * Whether a click on a keep button is the user's: a real click, or the one click a real Q or gamepad made on that button. A page
 * can click a button or make up the key itself, which would keep the page's sentence without the user choosing to.
 * The page also sees Q's click bubble, so another click it makes meanwhile, on any button, does not count.
 */
export const isUserKeep = (event: MouseEvent): boolean => {
  if (event.isTrusted) {
    return true
  }
  if (pressedKeep === undefined || event.currentTarget !== pressedKeep) {
    return false
  }
  pressedKeep = undefined
  return true
}

const SCROLL_PX_PER_MS = 0.6
/** A tap scrolls at least this far, however quickly the key comes up. */
const SCROLL_TAP_PX = 48

export type KeyActions = {
  /** The shown reply's scroller, unset while there is none. */
  scroller: () => HTMLElement | undefined
  /** False when there is no other part to pick, so the key reaches the page. */
  stepSegment: (step: 1 | -1) => boolean
  /** False when the footer shows no other language, so the key reaches the page. Without it Z and C reach the page. */
  stepLanguage?: (step: 1 | -1) => boolean
  play: (url: string) => void
  /** Whether entries can be kept for Anki. Without it Q reaches the page. */
  keeps?: boolean
  /** Opens the report page. Without it B reaches the page. */
  report?: () => void
}

/** Sent to a tag to close its explanation, whether the focus, the pointer or a click opened it. */
export const DISMISS_TAG = "dict-dismiss"

/** The open popover's actions, for what is not a key, like a gamepad. */
export type PopoverControls = {
  play: () => void
  keep: () => void
  /** `amount` is from -1, up at full speed, to 1. */
  scroll: (amount: number, elapsedMs: number) => void
  /** To the part on the right with 1, as shown, or on the left. */
  stepSegment: (step: 1 | -1) => void
  stepLanguage: (step: 1 | -1) => void
  /** Opens the explanation of the next tag that has one, or of the one before. Past either end it closes. */
  stepTag: (step: 1 | -1) => void
  /** Closes a tag's explanation. False when there is none. */
  closeTag: () => boolean
}

let controls: PopoverControls | undefined

/** The controls of the popover that listens for keys now, if any. */
export const openControls = (): PopoverControls | undefined => controls

/** Listen on the page until the returned function is called. Keys the popover uses do not reach the page. */
export const listenForKeys = ({
  scroller,
  stepSegment,
  stepLanguage,
  play,
  keeps = false,
  report,
}: KeyActions): (() => void) => {
  /** Scrolling frame by frame, because repeated smooth `scrollBy` calls move at different speeds in Chrome and Firefox. */
  let scrolling:
    { code: string; step: 1 | -1; held: boolean; moved: number; last: number; frame: number } | undefined

  const stopScroll = () => {
    if (scrolling !== undefined) {
      cancelAnimationFrame(scrolling.frame)
    }
    scrolling = undefined
  }

  const scrollFrame = (now: number) => {
    const target = scroller()
    if (scrolling === undefined || target === undefined) {
      scrolling = undefined
      return
    }
    // A frame's timestamp can be a little older than the key press.
    const distance = Math.max(0, now - scrolling.last) * SCROLL_PX_PER_MS
    const before = target.scrollTop
    target.scrollTop = before + scrolling.step * distance
    scrolling.last = now
    scrolling.moved += Math.abs(target.scrollTop - before)
    const atEnd =
      scrolling.step === 1
        ? target.scrollTop + target.clientHeight >= target.scrollHeight - 1
        : target.scrollTop <= 0
    if (atEnd || (!scrolling.held && scrolling.moved >= SCROLL_TAP_PX)) {
      scrolling = undefined
      return
    }
    scrolling.frame = requestAnimationFrame(scrollFrame)
  }

  const startScroll = (code: string, step: 1 | -1): boolean => {
    if (scroller() === undefined) {
      return false
    }
    // Key repeats keep the scroll that the first press started.
    if (scrolling?.code !== code) {
      stopScroll()
      scrolling = {
        code,
        step,
        held: true,
        moved: 0,
        last: performance.now(),
        frame: requestAnimationFrame(scrollFrame),
      }
    }
    return true
  }

  /** The first element matching `selector` in the topmost entry that is not scrolled out of view above. */
  const topmostShown = (selector: string): HTMLElement | undefined => {
    const target = scroller()
    if (target === undefined) {
      return undefined
    }
    const top = target.getBoundingClientRect().top
    return [...target.querySelectorAll<HTMLElement>(selector)].find(
      (element) => (element.closest("section") ?? element).getBoundingClientRect().bottom > top,
    )
  }

  const playShown = () => {
    const url = topmostShown("[data-audio]")?.dataset.audio
    if (url !== undefined) {
      play(url)
    }
  }

  /** Clicks the topmost keep button as the user, once unless `click` is false. Whether there is one. */
  const keepShown = (click: boolean): boolean => {
    const button = keeps ? topmostShown("[data-keep]") : undefined
    if (button !== undefined && click) {
      pressedKeep = button
      try {
        button.click()
      } finally {
        pressedKeep = undefined
      }
    }
    return button !== undefined
  }

  const OPEN_TAG = ":is(:focus, [data-open])"

  const closeTag = (): boolean => {
    const open = [...(scroller()?.querySelectorAll<HTMLElement>(`button[data-label]${OPEN_TAG}`) ?? [])]
    for (const tag of open) {
      tag.dispatchEvent(new Event(DISMISS_TAG))
      tag.blur()
    }
    return open.length > 0
  }

  const stepTag = (step: 1 | -1) => {
    const target = scroller()
    if (target === undefined) {
      return
    }
    // The ones that explain themselves are buttons, which open while they have the focus.
    const tags = [...target.querySelectorAll<HTMLElement>("button[data-label]")]
    const from = tags.findIndex((tag) => tag.matches(OPEN_TAG))
    const { top, bottom } = target.getBoundingClientRect()
    const next =
      from === -1
        ? (tags.find((tag) => {
            const box = tag.getBoundingClientRect()
            return box.top >= top && box.bottom <= bottom
          }) ?? tags[0])
        : tags[from + step]
    closeTag()
    if (next === undefined) {
      return
    }
    next.scrollIntoView({ block: "nearest" })
    // Once the scroll was told of, as it closes an open explanation.
    requestAnimationFrame(() => next.focus({ preventScroll: true }))
  }

  const handleKey = (event: KeyboardEvent): boolean => {
    const segmentStep = segmentSteps[event.code]
    if (segmentStep !== undefined) {
      return !event.repeat && stepSegment(segmentStep)
    }
    const languageStep = languageSteps[event.code]
    if (languageStep !== undefined) {
      // Only a real Z or C, so a page can't send the word to another server.
      return stepLanguage !== undefined && event.isTrusted && !event.repeat && stepLanguage(languageStep)
    }
    const scrollStep = scrollSteps[event.code]
    if (scrollStep !== undefined) {
      return startScroll(event.code, scrollStep)
    }
    if (event.code === KEEP_KEY) {
      return event.isTrusted && keepShown(!event.repeat)
    }
    if (event.code === REPORT_KEY) {
      // Only a real B, so a page can't open tabs.
      if (report === undefined || !event.isTrusted) {
        return false
      }
      if (!event.repeat) {
        report()
      }
      return true
    }
    if (event.code !== PLAY_KEY) {
      return false
    }
    if (!event.repeat) {
      playShown()
    }
    // Taken even without audio, so the page never sees E or Alt + E on words that have none.
    return true
  }

  const onKeyDown = (event: KeyboardEvent) => {
    // Alt stays allowed, because the popover is open while Alt is held.
    if (event.ctrlKey || event.metaKey || isTyping()) {
      return
    }
    if (handleKey(event)) {
      // Pages bind single letters too, like YouTube and Gmail.
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
  const onKeyUp = (event: KeyboardEvent) => {
    if (scrolling?.code === event.code) {
      scrolling.held = false
    }
  }
  window.addEventListener("keydown", onKeyDown, { capture: true })
  window.addEventListener("keyup", onKeyUp, { capture: true })
  // The key-up goes unseen once focus leaves the page.
  window.addEventListener("blur", stopScroll)
  const restoreAccessKeys = suspendAccessKeys([
    ...Object.keys(segmentSteps),
    ...Object.keys(scrollSteps),
    ...(stepLanguage === undefined ? [] : Object.keys(languageSteps)),
    PLAY_KEY,
    ...(keeps ? [KEEP_KEY] : []),
    ...(report === undefined ? [] : [REPORT_KEY]),
  ])
  const own: PopoverControls = {
    play: playShown,
    keep: () => void keepShown(true),
    stepSegment: (step) => void stepSegment(step),
    stepLanguage: (step) => void stepLanguage?.(step),
    stepTag,
    closeTag,
    scroll: (amount, elapsedMs) => {
      const target = scroller()
      if (target !== undefined) {
        target.scrollTop += amount * elapsedMs * SCROLL_PX_PER_MS
      }
    },
  }
  controls = own
  return () => {
    if (controls === own) {
      controls = undefined
    }
    restoreAccessKeys()
    window.removeEventListener("keydown", onKeyDown, { capture: true })
    window.removeEventListener("keyup", onKeyUp, { capture: true })
    window.removeEventListener("blur", stopScroll)
    stopScroll()
  }
}
