import { afterEach, describe, expect, it } from "vitest"
import { leavePage, PAGE_LEAVE_MS } from "./motion"

/** A review page: two cards in the editor's cell, as while one leaves and the next comes in, and parts beside them. */
const makePage = () => {
  const page = document.createElement("div")
  page.innerHTML = `
    <aside>Words</aside>
    <section>
      <div class="cell"><div data-seed="a">A</div><div data-seed="b">B</div></div>
      <div class="buttons">Send</div>
    </section>`
  document.body.append(page)
  const part = (selector: string) => page.querySelector<HTMLElement>(selector)!
  return { page, part }
}

const opacity = (element: Element) => Number(getComputedStyle(element).opacity)

afterEach(() => {
  document.body.replaceChildren()
})

describe("leavePage", () => {
  it("plays nothing when the word that left is not on the page", () => {
    const { page } = makePage()
    expect(leavePage(page, () => ({ id: "c", how: "send" }))).toEqual({ duration: 0 })
    expect(leavePage(page, () => undefined)).toEqual({ duration: 0 })
  })

  it("moves the card of the word that left, not the first card", () => {
    const { page, part } = makePage()
    const { tick } = leavePage(page, () => ({ id: "b", how: "send" })) as { tick: (t: number) => void }
    tick(0.5)
    expect(part('[data-seed="b"]').getAnimations()).toHaveLength(1)
    expect(part('[data-seed="a"]').getAnimations()).toHaveLength(1)
    expect(getComputedStyle(part('[data-seed="b"]')).transform).not.toBe("none")
  })

  it("ends with everything around the card faded", () => {
    const { page, part } = makePage()
    const { duration, tick } = leavePage(page, () => ({ id: "b", how: "drop" })) as {
      duration: number
      tick: (t: number) => void
    }
    expect(duration).toBe(PAGE_LEAVE_MS)
    tick(0)
    expect(opacity(part("aside"))).toBe(0)
    expect(opacity(part(".buttons"))).toBe(0)
    expect(opacity(part('[data-seed="b"]'))).toBe(0)
  })

  it("undoes it all when the page comes back before the end", () => {
    const { page, part } = makePage()
    const { tick } = leavePage(page, () => ({ id: "b", how: "send" })) as { tick: (t: number) => void }
    tick(0.1)
    expect(opacity(part("aside"))).toBeLessThan(1)
    // Svelte resets a cancelled outro with t = 1.
    tick(1)
    for (const element of page.querySelectorAll("*")) {
      expect(element.getAnimations()).toHaveLength(0)
      expect(opacity(element)).toBe(1)
    }
  })

  it("clears with the card that left last, when an earlier clear was cut short", () => {
    const { page, part } = makePage()
    let left = { id: "b", how: "send" as const }
    // Svelte keeps this for the next clear.
    const { tick } = leavePage(page, () => left) as { tick: (t: number) => void }
    tick(0.5)
    tick(1)
    // Another tab kept a word, the page came back with it, and it was sent.
    part('[data-seed="b"]').remove()
    part(".cell").insertAdjacentHTML("beforeend", '<div data-seed="c">C</div>')
    left = { id: "c", how: "send" }
    tick(0.5)
    expect(getComputedStyle(part('[data-seed="c"]')).transform).not.toBe("none")
    expect(opacity(part("aside"))).toBeLessThan(1)
  })

  it("fades the whole page when the card that left is gone by the time it clears", () => {
    const { page, part } = makePage()
    let left: { id: string; how: "send" } | undefined = { id: "b", how: "send" }
    const { tick } = leavePage(page, () => left) as { tick: (t: number) => void }
    part('[data-seed="b"]').remove()
    left = undefined
    tick(0.5)
    expect(opacity(page)).toBeLessThan(1)
  })
})
