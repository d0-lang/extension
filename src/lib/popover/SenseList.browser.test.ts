import { createRawSnippet, flushSync, mount, unmount } from "svelte"
import { fromStore, writable } from "svelte/store"
import { afterEach, describe, expect, it } from "vitest"
import type { LookupEntry } from "$lib/dict/types"
import SenseList from "./SenseList.svelte"

afterEach(() => document.body.replaceChildren())

const senses = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ glosses: [`meaning ${i + 1}`] })) as LookupEntry["senses"]

const show = (count: number) => {
  const store = writable(senses(count))
  const current = fromStore(store)
  const target = document.body.appendChild(document.createElement("div"))
  const app = mount(SenseList, {
    target,
    props: {
      get senses() {
        return current.current
      },
      item: createRawSnippet((sense: () => LookupEntry["senses"][number]) => ({
        render: () => `<span>${sense().glosses[0]}</span>`,
      })) as never,
      end: createRawSnippet(() => ({ render: () => "<i>Sources</i>" })),
    },
  })
  return { target, app, store, items: () => target.querySelectorAll("li").length }
}

describe("SenseList", () => {
  it("shows the first five of a word with many meanings, and the rest on a press", () => {
    const { target, app, items } = show(31)
    expect(items()).toBe(5)
    const more = target.querySelector("button")
    expect(more?.textContent).toBe("26 more meanings")
    expect(target.querySelectorAll("i").length).toBe(1)
    more?.click()
    flushSync()
    expect(items()).toBe(31)
    expect(target.querySelector("button")).toBeNull()
    unmount(app)
  })

  it("folds the next tab's entry, shown in the same list", () => {
    const { target, app, store, items } = show(31)
    target.querySelector("button")?.click()
    flushSync()
    store.set(senses(20))
    flushSync()
    expect(items()).toBe(5)
    unmount(app)
  })

  it("shows all of seven, as a button would take the place of two", () => {
    const { target, app, items } = show(7)
    expect(items()).toBe(7)
    expect(target.querySelector("button")).toBeNull()
    unmount(app)
  })
})
