import { afterEach, describe, expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import type { WordHit } from "../page/pick"
import { listenForKeys } from "../popover/keyboard"
import { showSubtitles, type Frame, type Subtitles } from "./controller"

/** Whether the test's input counts as the user's. Only the browser marks events as trusted, so it is stood in for. */
const input = vi.hoisted(() => ({ fromUser: true }))
vi.mock("../page/user-input", () => ({ isFromUser: () => input.fromUser }))

const host = { bars: () => ({ top: 0, bottom: 0 }) }
let popoverOpen = false
let subtitles: Subtitles | undefined
const options = {
  isEnabled: () => true,
  lookUp: vi.fn((_hit: WordHit, _lang: string, _byPad: boolean) => {
    popoverOpen = true
  }),
  isShown: () => false,
  isOpen: () => popoverOpen,
  close: () => {
    popoverOpen = false
    subtitles?.popoverClosed()
  },
}

let page = new AbortController()

/** A content script's context, which ends with the test. */
const createContext = () => {
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
  })
  const { signal } = page
  return {
    onInvalidated: () => {},
    signal,
    requestAnimationFrame: (tick: () => void) =>
      requestAnimationFrame(() => {
        if (!signal.aborted) {
          tick()
        }
      }),
    addEventListener: (
      target: EventTarget,
      type: string,
      listener: EventListener,
      init?: AddEventListenerOptions,
    ) => target.addEventListener(type, listener, { ...init, signal }),
  } as unknown as ContentScriptContext
}

afterEach(() => {
  page.abort()
  page = new AbortController()
  popoverOpen = false
  subtitles = undefined
  input.fromUser = true
  options.lookUp.mockClear()
  vi.unstubAllGlobals()
  document.body.innerHTML = ""
})

it("leaves the site its own subtitles when a frame fails, and shows them again once one works", async () => {
  const ctx = createContext()
  document.body.innerHTML = `<div class="player" style="position: relative; width: 640px; height: 360px"><video></video></div>`
  const frame: Frame = {
    player: document.querySelector<HTMLElement>(".player")!,
    video: document.querySelector("video")!,
    track: { lang: "ja", cues: [{ startMs: 0, endMs: 60_000, text: "こんにちは" }], fast: false },
    hidden: false,
    key: undefined,
  }
  let failing = false
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  showSubtitles(ctx, options, {
    host,
    isOn: async () => true,
    keys: [],
    frame: () => {
      if (failing) {
        throw new RangeError("Maximum call stack size exceeded")
      }
      return frame
    },
  }).start()
  const overlay = () => document.querySelector("[data-dadict-captions]")
  await vi.waitFor(() => expect(overlay()).not.toBeNull())
  failing = true
  await vi.waitFor(() => expect(overlay()).toBeNull())
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(warn).toHaveBeenCalledOnce()
  failing = false
  await vi.waitFor(() => expect(overlay()).not.toBeNull())
  warn.mockRestore()
})

describe("the keys", () => {
  /** Subtitles over a stand-in for the video, which only keeps its time and whether it plays. */
  const showOver = async (ms: number, more: Partial<Frame> = {}, isSteered = true) => {
    document.body.innerHTML = `<div class="player" style="position: relative; width: 640px; height: 360px"></div><input>`
    const video = {
      currentTime: ms / 1000,
      paused: true,
      playbackRate: 1,
      play: vi.fn(async () => {
        video.paused = false
      }),
      pause: () => {
        video.paused = true
      },
      addEventListener: () => {},
    }
    const frame: Frame = {
      player: document.querySelector<HTMLElement>(".player")!,
      video: video as unknown as HTMLVideoElement,
      track: {
        lang: "pl",
        cues: [
          { startMs: 1000, endMs: 2000, text: "Raz jeszcze" },
          { startMs: 2000, endMs: 3000, text: "Dwa lub trzy" },
          { startMs: 20_000, endMs: 21_000, text: "Koniec" },
        ],
        fast: false,
      },
      hidden: false,
      key: undefined,
      ...more,
    }
    subtitles = showSubtitles(createContext(), options, {
      host,
      isOn: async () => true,
      keys: [],
      frame: () => frame,
      isSteered: () => isSteered,
    })
    subtitles.start()
    await vi.waitFor(() => expect(document.querySelector("[data-dadict-captions]")).not.toBeNull())
    return video
  }

  /** Whether the page saw the key. */
  const press = (code: string, target: Element = document.body): boolean =>
    target.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true }))

  it("move the video, and keep the key from the page", async () => {
    const video = await showOver(2500)
    expect(press("KeyA")).toBe(false)
    expect(video.currentTime).toBeCloseTo(1.005)
    expect(press("KeyD")).toBe(false)
    expect(video.currentTime).toBeCloseTo(2.005)
    expect(video.play).not.toHaveBeenCalled()
  })

  it("play the line again, also from a pause", async () => {
    const video = await showOver(2500)
    press("KeyS")
    expect(video.currentTime).toBeCloseTo(2.005)
    expect(video.play).toHaveBeenCalledOnce()
  })

  it("follow shifted subtitles", async () => {
    const video = await showOver(3000, { shiftMs: 500 })
    press("KeyS")
    expect(video.currentTime).toBeCloseTo(2.505)
  })

  it("stay the page's past the last line, in a field, with a popover open, in an ad, and where not taken", async () => {
    let video = await showOver(20_500)
    expect(press("KeyD")).toBe(true)
    document.querySelector("input")!.focus()
    expect(press("KeyA", document.querySelector("input")!)).toBe(true)
    document.querySelector("input")!.blur()
    popoverOpen = true
    expect(press("KeyA")).toBe(true)
    popoverOpen = false
    expect(video.currentTime).toBe(20.5)
    page.abort()
    page = new AbortController()
    video = await showOver(2500, { hidden: true })
    expect(press("KeyA")).toBe(true)
    page.abort()
    page = new AbortController()
    video = await showOver(2500, {}, false)
    expect(press("KeyA")).toBe(true)
    expect(video.currentTime).toBe(2.5)
  })

  const picked = () => document.querySelector("[data-cursor]")?.textContent

  it("pick the word being said, or the one heard a moment ago while the video plays", async () => {
    const video = await showOver(2400)
    for (const [ms, paused, word] of [
      [2400, true, "lub"],
      [2000, true, "Dwa"],
      [2400, false, "Dwa"],
      [2700, false, "lub"],
      // The line changed before the viewer could press.
      [2100, false, "jeszcze"],
    ] as const) {
      video.currentTime = ms / 1000
      video.paused = paused
      press("ArrowLeft")
      expect(picked()).toBeUndefined()
      press("KeyW")
      expect(picked()).toBe(word)
      press("Escape")
    }
  })

  it("pick a word, move between words into the line before, and look one up", async () => {
    const video = await showOver(2950)
    video.paused = false
    expect(press("KeyW")).toBe(false)
    expect(video.paused).toBe(true)
    expect(picked()).toBe("trzy")
    press("KeyA")
    press("ArrowLeft")
    expect(picked()).toBe("Dwa")
    press("KeyA")
    expect(picked()).toBe("jeszcze")
    press("KeyD")
    expect(picked()).toBe("Dwa")
    press("KeyW")
    expect(options.lookUp.mock.calls.map(([hit]) => hit.word)).toEqual(["Dwa"])
    expect(video.currentTime).toBe(2.95)
  })

  it("pick by the times the words have, also in the line before", async () => {
    const words = [
      { letters: 0, startMs: 1000 },
      { letters: 3, startMs: 1600 },
      { letters: 6, startMs: 1950 },
    ]
    const cues = [
      { startMs: 1000, endMs: 2000, text: "one two three", words },
      { startMs: 2000, endMs: 3000, text: "four five" },
    ]
    const video = await showOver(2100, { track: { lang: "en", cues, fast: false } })
    video.paused = false
    press("KeyW")
    expect(picked()).toBe("two")
  })

  it("go back a step at a time, and play a video on only when the word paused it", async () => {
    const video = await showOver(2950)
    video.paused = false
    press("KeyW")
    press("Enter")
    expect(popoverOpen).toBe(true)
    // Escape is the popover's own while it is open.
    options.close()
    expect(picked()).toBe("trzy")
    expect(video.paused).toBe(true)
    press("Escape")
    expect(picked()).toBeUndefined()
    expect(video.paused).toBe(false)
    video.paused = true
    press("KeyW")
    press("Escape")
    expect(video.paused).toBe(true)
  })

  it("go on to the next word from an open popover with the arrows", async () => {
    await showOver(2950)
    press("KeyW")
    press("KeyW")
    expect(press("KeyA")).toBe(true)
    press("ArrowLeft")
    expect(popoverOpen).toBe(false)
    expect(picked()).toBe("lub")
  })

  it("let go of the word when the video plays by other means, or the line is played again", async () => {
    const video = await showOver(2950)
    press("KeyW")
    video.paused = false
    await vi.waitFor(() => expect(picked()).toBeUndefined())
    press("KeyW")
    press("KeyS")
    expect(picked()).toBeUndefined()
    expect(video.currentTime).toBeCloseTo(2.005)
    expect(video.paused).toBe(false)
  })

  it("are only the user's, so a page cannot look a word up", async () => {
    await showOver(2950)
    input.fromUser = false
    expect(press("KeyW")).toBe(true)
    expect(picked()).toBeUndefined()
  })

  it("let go of a word that no longer shows, and leave the video paused", async () => {
    const video = await showOver(2950)
    video.paused = false
    press("KeyW")
    // Into the silence, where nothing shows.
    video.currentTime = 10
    await vi.waitFor(() => expect(picked()).toBeUndefined())
    expect(video.paused).toBe(true)
    expect(press("KeyW")).toBe(true)
    expect(options.lookUp).not.toHaveBeenCalled()
  })

  it("leave Enter to a focused button, and every key to an open menu", async () => {
    await showOver(2950)
    const button = document.createElement("button")
    document.body.append(button)
    button.focus()
    press("KeyW", button)
    expect(document.activeElement).not.toBe(button)
    button.focus()
    expect(press("Enter", button)).toBe(true)
    const menu = document.createElement("div")
    menu.setAttribute("role", "menu")
    document.querySelector(".player")!.append(menu)
    expect(press("Escape")).toBe(true)
    menu.hidden = true
    expect(press("Escape")).toBe(false)
  })

  it("outline one piece of a word that a mark cut", async () => {
    await showOver(2950)
    press("KeyW")
    const word = document.querySelector<HTMLElement>("[data-cursor]")!
    const range = document.createRange()
    range.setStart(word.firstChild!, 0)
    range.setEnd(word.firstChild!, 2)
    subtitles!.markFor(word)!([range], "tint", true)
    expect([...document.querySelectorAll("[data-cursor]")].map((piece) => piece.textContent)).toEqual(["tr"])
  })

  it("work on a pad that was there before the subtitles", async () => {
    let pressed = -1
    const pad = {
      mapping: "standard",
      axes: [0, 0, 0, 0],
      get buttons() {
        return Array.from({ length: 17 }, (_, index) => ({ pressed: index === pressed }))
      },
    } as unknown as Gamepad
    vi.spyOn(navigator, "getGamepads").mockReturnValue([pad])
    vi.spyOn(document, "hasFocus").mockReturnValue(true)
    await showOver(2950)
    pressed = 14
    await vi.waitFor(() => expect(picked()).toBe("trzy"))
    pressed = 0
    await vi.waitFor(() => expect(options.lookUp).toHaveBeenCalledOnce())
    expect(options.lookUp.mock.calls[0]?.slice(1)).toEqual(["pl", true])
    vi.restoreAllMocks()
  })

  it("switch parts and languages in an open popover on a pad, which skips only without one", async () => {
    let pressed = -1
    let across = 0
    const pad = {
      mapping: "standard",
      get axes() {
        return [across, 0, 0, 0]
      },
      get buttons() {
        return Array.from({ length: 17 }, (_, index) => ({ pressed: index === pressed, value: 0 }))
      },
    } as unknown as Gamepad
    vi.spyOn(navigator, "getGamepads").mockReturnValue([pad])
    vi.spyOn(document, "hasFocus").mockReturnValue(true)
    const video = await showOver(2500)
    const stepSegment = vi.fn(() => false)
    const stepLanguage = vi.fn(() => true)
    const stop = listenForKeys({ scroller: () => undefined, stepSegment, stepLanguage, play: () => {} })
    popoverOpen = true
    pressed = 5
    await vi.waitFor(() => expect(stepSegment).toHaveBeenLastCalledWith(1))
    pressed = 4
    await vi.waitFor(() => expect(stepSegment).toHaveBeenLastCalledWith(-1))
    across = -1
    await vi.waitFor(() => expect(stepLanguage).toHaveBeenLastCalledWith(-1))
    expect(popoverOpen).toBe(true)
    expect(video.currentTime).toBe(2.5)
    stop()
    popoverOpen = false
    pressed = 5
    await vi.waitFor(() => expect(video.currentTime).toBe(7.5))
    vi.restoreAllMocks()
  })

  it("close a tag's explanation with B, and the popover with the next one", async () => {
    let pressed = -1
    const pad = {
      mapping: "standard",
      axes: [0, 0, 0, 0],
      get buttons() {
        return Array.from({ length: 17 }, (_, index) => ({ pressed: index === pressed, value: 0 }))
      },
    } as unknown as Gamepad
    vi.spyOn(navigator, "getGamepads").mockReturnValue([pad])
    vi.spyOn(document, "hasFocus").mockReturnValue(true)
    await showOver(2500)
    const scroller = document.body.appendChild(document.createElement("div"))
    const tag = scroller.appendChild(document.createElement("button"))
    tag.dataset.label = ""
    tag.focus()
    const stop = listenForKeys({ scroller: () => scroller, stepSegment: () => false, play: () => {} })
    popoverOpen = true
    pressed = 1
    await vi.waitFor(() => expect(document.activeElement).not.toBe(tag))
    expect(popoverOpen).toBe(true)
    pressed = -1
    await new Promise((resolve) => setTimeout(resolve, 60))
    pressed = 1
    await vi.waitFor(() => expect(popoverOpen).toBe(false))
    stop()
    vi.restoreAllMocks()
  })
})
