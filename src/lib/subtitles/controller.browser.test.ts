import { afterEach, describe, expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { showSubtitles, type Frame } from "./controller"

const host = { bars: () => ({ top: 0, bottom: 0 }) }
let popoverOpen = false
const options = {
  isEnabled: () => true,
  lookUp: () => {},
  isShown: () => false,
  isOpen: () => popoverOpen,
  close: () => {},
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

describe("the jump keys", () => {
  /** Subtitles over a stand-in for the video, which only keeps its time and whether it plays. */
  const showOver = async (ms: number, more: Partial<Frame> = {}, takesJumpKeys = true) => {
    document.body.innerHTML = `<div class="player" style="position: relative; width: 640px; height: 360px"></div><input>`
    const video = {
      currentTime: ms / 1000,
      paused: true,
      play: vi.fn(async () => {}),
    }
    const frame: Frame = {
      player: document.querySelector<HTMLElement>(".player")!,
      video: video as unknown as HTMLVideoElement,
      track: {
        lang: "pl",
        cues: [
          { startMs: 1000, endMs: 2000, text: "Raz" },
          { startMs: 2000, endMs: 3000, text: "Dwa" },
        ],
        fast: false,
      },
      hidden: false,
      key: undefined,
      ...more,
    }
    showSubtitles(createContext(), options, {
      host,
      isOn: async () => true,
      keys: [],
      frame: () => frame,
      takesJumpKeys: () => takesJumpKeys,
    }).start()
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
    let video = await showOver(2500)
    expect(press("KeyD")).toBe(true)
    document.querySelector("input")!.focus()
    expect(press("KeyA", document.querySelector("input")!)).toBe(true)
    document.querySelector("input")!.blur()
    popoverOpen = true
    expect(press("KeyA")).toBe(true)
    popoverOpen = false
    expect(video.currentTime).toBe(2.5)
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
})
