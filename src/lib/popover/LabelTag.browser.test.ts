import { flushSync, mount, unmount } from "svelte"
import { afterEach, describe, expect, it } from "vitest"
import LabelTag from "./LabelTag.svelte"

afterEach(() => document.body.replaceChildren())

const press = (target: Element) =>
  target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }))

describe("LabelTag", () => {
  it("pins its tooltip on a click, for selecting its text, until a press outside both", () => {
    const target = document.body.appendChild(document.createElement("div"))
    const app = mount(LabelTag, { target, props: { label: "m", explanation: { name: "masculine" } } })
    const tag = target.querySelector("button")!
    const tip = target.querySelector("[role=tooltip]")!
    expect(tip.classList).toContain("pointer-events-none")

    tag.click()
    flushSync()
    expect(tip.classList).not.toContain("pointer-events-none")

    press(tip)
    tag.blur()
    flushSync()
    expect(tip.classList).not.toContain("pointer-events-none")

    press(document.body)
    flushSync()
    expect(tip.classList).toContain("pointer-events-none")
    expect(tip.classList).toContain("invisible")
    unmount(app)
  })

  it("lets go on a second click, and stays closed under the pointer until it leaves", () => {
    const target = document.body.appendChild(document.createElement("div"))
    const app = mount(LabelTag, { target, props: { label: "m", explanation: { name: "masculine" } } })
    const tag = target.querySelector("button")!
    const tip = target.querySelector("[role=tooltip]")!
    const move = () => tag.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }))
    move()
    tag.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
    tag.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
    move()
    flushSync()
    expect(tip.classList).toContain("invisible")

    tag.dispatchEvent(new PointerEvent("pointerleave"))
    move()
    flushSync()
    expect(tip.classList).not.toContain("invisible")
    unmount(app)
  })

  it("shows its tooltip over everything, so a fade around the tag does not cut it off", () => {
    const target = document.body.appendChild(document.createElement("div"))
    const app = mount(LabelTag, { target, props: { label: "m", explanation: { name: "masculine" } } })
    const tag = target.querySelector("button")!
    const tip = target.querySelector("[role=tooltip]")!
    tag.focus()
    flushSync()
    expect(tip.matches(":popover-open")).toBe(true)
    expect(tip.getBoundingClientRect().top).toBeGreaterThanOrEqual(tag.getBoundingClientRect().bottom)
    tag.blur()
    flushSync()
    expect(tip.matches(":popover-open")).toBe(false)
    unmount(app)
  })

  it("tells of the right stick only under the mouse, in a popover a gamepad opened", () => {
    for (const [byPad, how, hinted] of [
      [true, "mouse", true],
      [true, "stick", false],
      [false, "mouse", false],
    ] as const) {
      const target = document.body.appendChild(document.createElement("div"))
      const props = { label: "m", explanation: { name: "masculine" }, byPad }
      const app = mount(LabelTag, { target, props })
      const tag = target.querySelector("button")!
      if (how === "mouse") {
        tag.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }))
      } else {
        tag.focus()
      }
      flushSync()
      expect(target.querySelector("[data-pad-hint]") !== null).toBe(hinted)
      unmount(app)
    }
  })

  it("stays in the window when the hint makes it taller", () => {
    const target = document.body.appendChild(document.createElement("div"))
    target.style.cssText = "position: fixed; left: 0"
    const props = { label: "m", explanation: { name: "masculine" }, byPad: true }
    const app = mount(LabelTag, { target, props })
    const tag = target.querySelector("button")!
    const tip = target.querySelector("[role=tooltip]")!
    tag.focus()
    flushSync()
    // Just enough room under the tag for the explanation alone.
    const alone = tip.getBoundingClientRect().height
    tag.blur()
    flushSync()
    target.style.bottom = `${alone + 14}px`
    tag.focus()
    flushSync()
    expect(tip.getBoundingClientRect().top).toBeGreaterThan(tag.getBoundingClientRect().top)
    tag.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }))
    flushSync()
    expect(tip.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight)
    unmount(app)
  })
})
