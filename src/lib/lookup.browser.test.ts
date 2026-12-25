import { expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { createLookup } from "./lookup"
import type { WordHit } from "./page/pick"

/** A content script's context, which ends with `page`. */
const createContext = () => {
  const page = new AbortController()
  const ctx = {
    signal: page.signal,
    onInvalidated: () => {},
    addEventListener: (
      target: EventTarget,
      type: string,
      listener: EventListener,
      init?: AddEventListenerOptions,
    ) => target.addEventListener(type, listener, { ...init, signal: page.signal }),
  } as unknown as ContentScriptContext
  return { ctx, page }
}

const hitOnPage = (): WordHit => {
  document.body.textContent = "słowo"
  const range = document.createRange()
  range.selectNodeContents(document.body)
  const anchor = { top: 0, bottom: 0, left: 0, right: 0 }
  return { word: "słowo", anchor, element: document.body, range }
}

it("keeps an Escape that cancels a popover still opening from the page", async () => {
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
  })
  vi.stubGlobal("createShadowRootUi", () => new Promise(() => {}))
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const escape = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }))
  const hit = hitOnPage()
  subtitleOptions.lookUp(hit, "pl", false)
  expect(escape()).toBe(false)
  expect(escape()).toBe(true)
  page.abort()
})

it("draws the popover for a gamepad, larger", async () => {
  vi.stubGlobal("browser", {
    storage: {
      local: { get: async () => ({ textScale: 1.15, padTextScale: 1.75 }) },
      onChanged: { addListener: () => {} },
    },
    runtime: { sendMessage: () => new Promise(() => {}) },
  })
  let target: HTMLElement | undefined
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => {
        target = document.createElement("div")
        onMount(target)
      },
      remove: () => {},
    }),
  )
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const hit = hitOnPage()
  for (const [byPad, scale] of [
    [true, "1.75"],
    [false, "1.15"],
  ] as const) {
    target = undefined
    subtitleOptions.lookUp(hit, "pl", byPad)
    await vi.waitFor(() => expect(target).toBeDefined())
    const popover = target!.querySelector<HTMLElement>("[role=dialog]")!
    expect(popover.style.getPropertyValue("--popover-scale")).toBe(scale)
  }
  page.abort()
})

it("opens a piece cut across two words on the one pointed at", async () => {
  const entry = (lemma: string, gloss: string) => ({ lemma, pos: "X", senses: [{ glosses: [gloss] }] })
  const answers: Record<string, object> = {
    はま: {
      entries: [{ ...entry("は", "topic"), match: ["はまだ"] }, entry("まだ", "still")],
      segments: [
        { text: "は", entries: [0] },
        { text: "まだ", entries: [1], word: 1 },
      ],
    },
  }
  const asked: Array<string> = []
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
    runtime: {
      sendMessage: async ({ type, word }: { type: string; word: string }) => {
        if (type !== "lookup:request") {
          return undefined
        }
        asked.push(word)
        const found = {
          ok: true,
          languages: [],
          paused: [],
          tried: [],
          lang: "ja_en",
          sources: [],
          labels: {},
        }
        return { ...found, ...answers[word] }
      },
    },
  })
  let target: HTMLElement | undefined
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => onMount((target = document.createElement("div"))),
      remove: () => {},
    }),
  )
  document.body.textContent = "彼はまだ来ない"
  const over = (start: number, end: number) => {
    const range = document.createRange()
    range.setStart(document.body.firstChild!, start)
    range.setEnd(document.body.firstChild!, end)
    return range
  }
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const marks = () => [...CSS.highlights.values()].flatMap((highlight) => [...highlight].map(String))
  const { left, right, top, bottom } = over(2, 3).getBoundingClientRect()
  const onMa = { clientX: (left + right) / 2, clientY: (top + bottom) / 2 }
  window.dispatchEvent(new PointerEvent("pointerdown", onMa))
  for (const [byPad, word, gloss, other] of [
    [false, "まだ", "still", "topic"],
    // The first letter, wherever the pointer was left.
    [true, "は", "topic", "still"],
  ] as const) {
    const anchor = { top: 0, bottom: 0, left: 0, right: 0 }
    subtitleOptions.lookUp({ word: "はま", anchor, element: document.body, range: over(1, 3) }, "ja", byPad)
    await vi.waitFor(() => expect(marks()).toEqual([word]))
    await vi.waitFor(() => expect(target?.textContent).toContain(gloss))
    expect(target!.textContent).not.toContain(other)
  }
  expect(asked).toEqual(["はま", "はま"])
  page.abort()
})
