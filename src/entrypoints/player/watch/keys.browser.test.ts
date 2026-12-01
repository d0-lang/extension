import { afterEach, describe, expect, it } from "vitest"
import { actionOf } from "./keys"

afterEach(() => {
  document.body.replaceChildren()
})

/** A key pressed in `target`, which is the page when left out. */
const press = (key: string, target: Element = document.body, init: KeyboardEventInit = {}) => {
  let event: KeyboardEvent | undefined
  target.addEventListener("keydown", (pressed) => (event = pressed as KeyboardEvent), { once: true })
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }))
  return actionOf(event!)
}

const element = (html: string): Element => {
  document.body.innerHTML = html
  return document.body.firstElementChild!
}

describe("actionOf", () => {
  it("knows a video site's keys, in either case", () => {
    expect(press(" ")).toBe("toggle")
    expect(press("K")).toBe("toggle")
    expect(press("ArrowLeft")).toBe("back")
    expect(press("ArrowUp")).toBe("louder")
    expect(press("f")).toBe("fullscreen")
    expect(press("g")).toBe("earlier")
    expect(press("H")).toBe("later")
    expect(press("<", document.body, { shiftKey: true })).toBe("slower")
    expect(press(">", document.body, { shiftKey: true })).toBe("faster")
  })

  it("times the translation with Shift", () => {
    expect(press("G", document.body, { shiftKey: true })).toBe("translationEarlier")
    expect(press("H", document.body, { shiftKey: true })).toBe("translationLater")
  })

  it("leaves keys with a modifier, like a lookup's Alt", () => {
    expect(press("f", document.body, { altKey: true })).toBeUndefined()
    expect(press("f", document.body, { ctrlKey: true })).toBeUndefined()
  })

  it("leaves keys to a field or a button, but not a slider", () => {
    expect(press("f", element("<input type=text>"))).toBeUndefined()
    expect(press(" ", element("<button>Play</button>"))).toBeUndefined()
    expect(press("ArrowRight", element("<input type=range>"))).toBe("forward")
    expect(press(" ", element("<input type=range>"))).toBe("toggle")
  })
})
