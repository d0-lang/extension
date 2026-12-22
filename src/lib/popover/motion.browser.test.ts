import { afterEach, describe, expect, it } from "vitest"
import { dip, glider, sideOf, slideIn } from "./motion"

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

describe("sideOf", () => {
  it("is the side the item lies on, and none for the same one or one not in the row", () => {
    expect(sideOf(0, 2)).toBe("right")
    expect(sideOf(2, 0)).toBe("left")
    expect(sideOf(1, 1)).toBeUndefined()
    expect(sideOf(-1, 1)).toBeUndefined()
  })
})

describe("slideIn", () => {
  it("moves only with a side, and never past the edge it comes from", () => {
    const content = document.body.appendChild(document.createElement("div"))
    slideIn(content, undefined)
    expect(content.getAnimations()).toHaveLength(0)
    slideIn(content, "right")
    const [animation] = content.getAnimations()
    animation!.pause()
    const { transform, clipPath } = getComputedStyle(content)
    expect(new DOMMatrix(transform).e).toBe(14)
    expect(clipPath).toBe("inset(0px 14px 0px 0px)")
  })

  it("stands on whole screen pixels all the way, where text is sharp", () => {
    const content = document.body.appendChild(document.createElement("div"))
    slideIn(content, "right")
    const [slide] = content.getAnimations()
    slide!.pause()
    const places = Array.from({ length: 30 }, (_, step) => {
      slide!.currentTime = step * 5
      return new DOMMatrix(getComputedStyle(content).transform).e * devicePixelRatio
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
