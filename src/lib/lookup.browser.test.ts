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
  return { word: "słowo", anchor, element: document.body, range, letter: 0 }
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
