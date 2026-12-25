// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { watchAltHold } from "./hold"
import type { WordHit } from "./pick"

/** Longer than the hold waits for the cursor to settle on a word. */
const SETTLED_MS = 500

/** The parts of the context the hold uses, on fake timers. */
const fakeContext = (signal: AbortSignal) =>
  ({
    signal,
    addEventListener: (
      target: EventTarget,
      type: string,
      listener: (event: Event) => void,
      options?: AddEventListenerOptions,
    ) => target.addEventListener(type, listener as EventListener, { ...options, signal }),
    setTimeout: (handler: () => void, ms: number) => window.setTimeout(handler, ms),
    requestAnimationFrame: (callback: () => void) => window.setTimeout(callback, 16),
  }) as unknown as ContentScriptContext

/** A hit on `word` at the start of `node`, drawn at `left`. */
const hitOn = (node: Text, word: string, left: number): WordHit => {
  const range = document.createRange()
  range.setStart(node, 0)
  range.setEnd(node, word.length)
  return {
    word,
    anchor: { top: 10, bottom: 30, left, right: left + 40 },
    element: node.parentElement,
    range,
    letter: 0,
  }
}

/**
 * Sends `event` as the user's, or as one the page made up. Only the browser marks events as trusted, so here the flag
 * is set by hand.
 */
const send = (event: Event, fromUser: boolean) => {
  Object.defineProperty(event, "isTrusted", { value: fromUser })
  window.dispatchEvent(event)
}

const pressAlt = (fromUser = true) => send(new KeyboardEvent("keydown", { code: "AltLeft" }), fromUser)

const movePointer = (x: number, fromUser = true) => {
  send(new MouseEvent("pointermove", { clientX: x, clientY: 20 }), fromUser)
  vi.advanceTimersByTime(SETTLED_MS)
}

describe("watchAltHold", () => {
  let aborts: AbortController
  let show: ReturnType<typeof vi.fn<(hit: WordHit) => void>>

  let close: ReturnType<typeof vi.fn<() => void>>
  let isOpenOn: (hit: WordHit) => boolean

  /** Hold with the cursor on whatever `hits` returns for each move, in turn. */
  const hold = (hits: Array<WordHit>, { cursorFromUser = true, altFromUser = true } = {}) => {
    const queue = [...hits]
    watchAltHold(fakeContext(aborts.signal), {
      isEnabled: () => true,
      wordAt: () => queue.shift(),
      isOverPopover: () => false,
      popoverScroller: () => undefined,
      show,
      isOpenOn: (hit) => isOpenOn(hit),
      close,
    })
    movePointer(0, cursorFromUser)
    pressAlt(altFromUser)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    aborts = new AbortController()
    show = vi.fn<(hit: WordHit) => void>()
    close = vi.fn<() => void>()
    isOpenOn = () => true
    // happy-dom lays nothing out, so a range is drawn while its text is in the page and not hidden.
    vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (this: Range) {
      const shown = this.startContainer.isConnected && this.startContainer.parentElement?.hidden === false
      return (shown ? [new DOMRect()] : []) as unknown as DOMRectList
    })
    document.body.innerHTML = `<p>Kaiser</p><p>Kaiser</p>`
  })

  afterEach(() => {
    aborts.abort()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const texts = () => [...document.querySelectorAll("p")].map((paragraph) => paragraph.firstChild as Text)

  it("looks nothing up for an Alt press and cursor the page made up", () => {
    const [first] = texts()
    hold([hitOn(first!, "Kaiser", 10)], { cursorFromUser: false, altFromUser: false })
    expect(show).not.toHaveBeenCalled()
  })

  it("looks nothing up for an Alt press the page made up, with the user's cursor on a word", () => {
    const [first] = texts()
    hold([hitOn(first!, "Kaiser", 10)], { altFromUser: false })
    expect(show).not.toHaveBeenCalled()
  })

  it("does not follow a cursor the page made up during a real hold", () => {
    const [first, second] = texts()
    hold([hitOn(first!, "Kaiser", 10), hitOn(second!, "Kaiser", 10)])
    movePointer(1, false)
    expect(show).toHaveBeenCalledTimes(1)
  })

  it("leaves the wheel to the popover's sideways part while the cursor is on it and it overflows", () => {
    const scroller = document.createElement("div")
    const sideways = document.createElement("div")
    const scrollBy = vi.fn()
    scroller.scrollBy = scrollBy
    Object.defineProperties(sideways, { scrollWidth: { value: 300 }, clientWidth: { value: 100 } })
    vi.spyOn(sideways, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 100, 30))
    watchAltHold(fakeContext(aborts.signal), {
      isEnabled: () => true,
      wordAt: () => undefined,
      isOverPopover: () => false,
      popoverScroller: () => scroller,
      popoverSideways: () => sideways,
      show,
      isOpenOn,
      close,
    })
    pressAlt()
    const wheel = (y: number) => {
      const event = new WheelEvent("wheel", { deltaY: 40, cancelable: true })
      // happy-dom leaves these out of a wheel event's init.
      Object.defineProperties(event, {
        altKey: { value: true },
        clientX: { value: 50 },
        clientY: { value: y },
      })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(wheel(110)).toBe(false)
    expect(scrollBy).not.toHaveBeenCalled()
    expect(wheel(20)).toBe(true)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it("does not look a word up again when the text moves under a still cursor", () => {
    const [first] = texts()
    hold([hitOn(first!, "Kaiser", 10), hitOn(first!, "Kaiser", 14), hitOn(first!, "Kaiser", 18)])
    movePointer(1)
    movePointer(2)
    expect(show).toHaveBeenCalledTimes(1)
  })

  it("looks a piece up again once the cursor is on a letter of its other word", () => {
    const [first] = texts()
    const on = (letter: number) => ({ ...hitOn(first!, "Kaiser", 10), letter })
    // Opened on the letters from the third.
    isOpenOn = ({ letter }) => letter >= 2
    hold([on(3), on(2), on(1)])
    movePointer(1)
    expect(show).toHaveBeenCalledTimes(1)
    movePointer(2)
    expect(show).toHaveBeenCalledTimes(2)
    expect(show.mock.calls[1]![0].letter).toBe(1)
  })

  it("looks up the letter the cursor settles on", () => {
    const [first, second] = texts()
    const on = (letter: number) => ({ ...hitOn(second!, "Kaiser", 10), letter })
    hold([hitOn(first!, "Kaiser", 10), on(0), on(4)])
    // Both moves land before the wait is over.
    for (const x of [1, 2]) {
      send(new MouseEvent("pointermove", { clientX: x, clientY: 20 }), true)
      vi.advanceTimersByTime(20)
    }
    vi.advanceTimersByTime(SETTLED_MS)
    expect(show).toHaveBeenCalledTimes(2)
    expect(show.mock.calls[1]![0].letter).toBe(4)
  })

  it("looks up the same word again in another text node, even at the same place", () => {
    const [first, second] = texts()
    // Where on screen is the same, as when the page puts new text in the old one's place.
    hold([hitOn(first!, "Kaiser", 10), hitOn(second!, "Kaiser", 10)])
    movePointer(1)
    expect(show).toHaveBeenCalledTimes(2)
    expect(show.mock.calls[1]![0].range.startContainer).toBe(second)
  })

  it("closes when the shown word leaves the screen and no word is under the cursor", () => {
    const [first] = texts()
    hold([hitOn(first!, "Kaiser", 10)])
    first!.parentElement!.hidden = true
    vi.advanceTimersByTime(SETTLED_MS)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it("shows the word under the cursor when the shown word's text is replaced", () => {
    const [first, second] = texts()
    hold([hitOn(first!, "Kaiser", 10), hitOn(second!, "Kaiser", 10)])
    first!.remove()
    vi.advanceTimersByTime(SETTLED_MS)
    expect(close).not.toHaveBeenCalled()
    expect(show.mock.calls[1]![0].range.startContainer).toBe(second)
  })
})
