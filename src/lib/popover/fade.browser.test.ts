import { afterEach, describe, expect, it } from "vitest"
import { fadeMore } from "./fade"

afterEach(() => document.body.replaceChildren())

/** Observers and scroll events run by the end of a frame. */
const settled = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)))

const scrollerOf = (height: number) => {
  const scroller = document.body.appendChild(document.createElement("div"))
  scroller.style.cssText = "height: 100px; overflow-y: auto"
  const content = scroller.appendChild(document.createElement("div"))
  content.style.height = `${height}px`
  return { scroller, content }
}

describe("fadeMore", () => {
  it("marks a scroller until its end is in view", async () => {
    const { scroller } = scrollerOf(300)
    const stop = fadeMore(scroller)
    await settled()
    expect(scroller.hasAttribute("data-more")).toBe(true)
    scroller.scrollTop = 200
    await settled()
    expect(scroller.hasAttribute("data-more")).toBe(false)
    stop()
  })

  it("does not mark one with only its padding below", async () => {
    const { scroller } = scrollerOf(108)
    const stop = fadeMore(scroller)
    await settled()
    expect(scroller.hasAttribute("data-more")).toBe(false)
    stop()
  })

  it("does not mark one that shows everything, until what it holds grows", async () => {
    const { scroller, content } = scrollerOf(80)
    const stop = fadeMore(scroller)
    await settled()
    expect(scroller.hasAttribute("data-more")).toBe(false)
    content.style.height = "300px"
    await settled()
    expect(scroller.hasAttribute("data-more")).toBe(true)
    stop()
  })

  it("marks one that gets more to hold, like another tab's entries", async () => {
    const { scroller } = scrollerOf(80)
    const stop = fadeMore(scroller)
    await settled()
    scroller.appendChild(document.createElement("div")).style.height = "80px"
    await settled()
    expect(scroller.hasAttribute("data-more")).toBe(true)
    stop()
  })
})
