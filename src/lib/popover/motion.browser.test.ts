import { afterEach, describe, expect, it } from "vitest"
import { dip, flick, glider, sideOf, slideIn } from "./motion"

afterEach(() => document.body.replaceChildren())

/** A row of buttons 50px apart, and how to pick one, which draws the highlight in it. */
const makeRow = () => {
  const row = document.body.appendChild(document.createElement("div"))
  row.style.cssText = "position: relative; width: 300px; height: 20px"
  const buttons = [0, 1, 2].map((index) => {
    const button = row.appendChild(document.createElement("div"))
    button.style.cssText = `position: absolute; left: ${index * 50}px; width: 40px; height: 20px`
    return button
  })
  const glide = glider()
  const pick = (index: number) => {
    row.querySelector("span")?.remove()
    const highlight = document.createElement("span")
    highlight.style.cssText = "position: absolute; left: 0; width: 100%; height: 20px"
    buttons[index]!.append(highlight)
    glide(highlight)
    const [animation] = highlight.getAnimations()
    animation?.pause()
    return {
      animation,
      left: () => highlight.getBoundingClientRect().left - row.getBoundingClientRect().left,
    }
  }
  return pick
}

/** Moves the buttons 30px along, as when the popover widens. */
const moveRow = () => {
  for (const button of document.querySelectorAll<HTMLElement>("div > div")) {
    button.style.marginLeft = "30px"
  }
}

describe("sideOf", () => {
  it("is the side the item lies on, and none for the same one or one not in the row", () => {
    expect(sideOf(0, 2)).toBe("right")
    expect(sideOf(2, 0)).toBe("left")
    expect(sideOf(1, 1)).toBeUndefined()
    expect(sideOf(-1, 1)).toBeUndefined()
  })
})

/** Content that can slide, as the popover's is `relative`. */
const makeContent = () => {
  const content = document.body.appendChild(document.createElement("div"))
  content.style.position = "relative"
  return content
}

const leftOf = (content: Element) => parseFloat(getComputedStyle(content).left)

describe("slideIn", () => {
  it("moves only with a side, and never past the edge it comes from", () => {
    const content = makeContent()
    slideIn(content, undefined)
    expect(content.getAnimations()).toHaveLength(0)
    slideIn(content, "right")
    const [animation] = content.getAnimations()
    animation!.pause()
    expect(leftOf(content)).toBe(14)
    // Cut on the right by as much, so its right edge stays where the popover's is.
    expect(getComputedStyle(content).clipPath).toMatch(/^inset\(-\d+px 14px /)
  })

  it("leaves a fixed tooltip inside where it is", () => {
    const content = makeContent()
    const tooltip = content.appendChild(document.createElement("span"))
    tooltip.style.cssText = "position: fixed; left: 50px; top: 60px"
    slideIn(content, "right")
    content.getAnimations().forEach((animation) => animation.pause())
    const { left, top } = tooltip.getBoundingClientRect()
    expect([left, top]).toEqual([50, 60])
  })

  it("stands on whole screen pixels all the way, where text is sharp", () => {
    const content = makeContent()
    slideIn(content, "right")
    const [slide] = content.getAnimations()
    slide!.pause()
    const places = Array.from({ length: 30 }, (_, step) => {
      slide!.currentTime = step * 5
      return leftOf(content) * devicePixelRatio
    })
    for (const [index, place] of places.entries()) {
      expect(place).toBeCloseTo(Math.round(place))
      expect(place).toBeLessThanOrEqual(places[index - 1] ?? Infinity)
    }
    expect(places[0]).toBeGreaterThan(0)
    expect(places.at(-1)).toBe(0)
  })
})

describe("glider", () => {
  it("does not move the first highlight, and starts the next where that one was", () => {
    const pick = makeRow()
    expect(pick(0).animation).toBeUndefined()
    const next = pick(2)
    expect(next.left()).toBeCloseTo(0)
    next.animation!.finish()
    expect(next.left()).toBeCloseTo(100)
  })

  it("goes on from where it is when the next pick comes before it has arrived", () => {
    const pick = makeRow()
    pick(0)
    const cut = pick(2)
    cut.animation!.currentTime = 60
    const was = cut.left()
    expect(was).toBeGreaterThan(0)
    expect(was).toBeLessThan(100)
    expect(pick(1).left()).toBeCloseTo(was)
  })

  it("starts from where the last button is now, when the row has moved since", () => {
    const pick = makeRow()
    pick(0)
    moveRow()
    expect(pick(1).left()).toBeCloseTo(30)
  })

  it("goes on from where it is when the row moves during a glide", () => {
    const pick = makeRow()
    pick(0)
    const cut = pick(2)
    cut.animation!.currentTime = 60
    moveRow()
    const was = cut.left()
    expect(pick(1).left()).toBeCloseTo(was)
  })
})

describe("dip", () => {
  it("sinks the keycap and leaves it as it was", () => {
    const keycap = document.body.appendChild(document.createElement("div"))
    dip(keycap)
    const [animation] = keycap.getAnimations()
    animation!.pause()
    expect(getComputedStyle(keycap).translate).toBe("0px 1px")
    animation!.finish()
    expect(getComputedStyle(keycap).translate).toBe("none")
    expect(() => dip(null)).not.toThrow()
  })
})

describe("flick", () => {
  it("moves the cap from the middle to where it leans", () => {
    const cap = document.body.appendChild(document.createElement("div"))
    flick(cap, -2.5)
    const [move] = cap.getAnimations()
    move!.pause()
    move!.currentTime = 0
    expect(getComputedStyle(cap).translate).toBe("-2.5px")
    cap.remove()
    expect(() => flick(undefined, 1)).not.toThrow()
  })
})
