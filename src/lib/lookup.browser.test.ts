import { expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { createLookup } from "./lookup"
import type { WordHit } from "./page/pick"

it("keeps an Escape that cancels a popover still opening from the page", async () => {
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
  })
  vi.stubGlobal("createShadowRootUi", () => new Promise(() => {}))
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
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const escape = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }))
  document.body.textContent = "słowo"
  const range = document.createRange()
  range.selectNodeContents(document.body)
  const anchor = { top: 0, bottom: 0, left: 0, right: 0 }
  subtitleOptions.lookUp({ word: "słowo", anchor, element: document.body, range } as WordHit, "pl")
  expect(escape()).toBe(false)
  expect(escape()).toBe(true)
  page.abort()
})
