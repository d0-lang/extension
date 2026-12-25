import { flushSync, mount, unmount } from "svelte"
import { expect, it } from "vitest"
import type { CreditSource } from "$lib/storage"
import SourceCredits from "./SourceCredits.svelte"

const source = (name: string): CreditSource => ({ name, url: `https://${name}.example`, license: "CC0" })

/** The credits of `names`, until `run` returns. */
const withCredits = (names: Array<string>, run: (target: HTMLElement) => void) => {
  const target = document.body.appendChild(document.createElement("div"))
  const app = mount(SourceCredits, { target, props: { sources: names.map(source), offered: ["de_en"] } })
  run(target)
  void unmount(app)
  target.remove()
}

it("folds sources into a line that names the first ones, and unfolds every credit", () => {
  withCredits(["one", "two", "three", "four"], (target) => {
    expect(target.textContent.trim()).toBe("Built from one, two, and 2 more")
    target.querySelector("button")!.click()
    flushSync()
    expect([...target.querySelectorAll("li")].map((item) => item.textContent.trim())).toEqual(
      ["one", "two", "three", "four"].map((name) => `Derived from ${name}, under CC0.`),
    )
  })
})

it("shows a lone source's credit as it is", () => {
  withCredits(["one"], (target) => {
    expect(target.querySelector("button")).toBeNull()
    expect(target.textContent.trim()).toBe("Derived from one, under CC0.")
  })
})
