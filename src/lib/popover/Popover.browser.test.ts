import { flushSync, mount, unmount } from "svelte"
import { afterEach, expect, it, vi } from "vitest"
import type { LookupReply } from "$lib/messages"
import { openControls } from "./keyboard"
import Popover from "./Popover.svelte"

const mounted: Array<() => void> = []
afterEach(() => {
  mounted.splice(0).forEach((unmountIt) => unmountIt())
  document.body.replaceChildren()
  document.documentElement.removeAttribute("dir")
})

const REPLIES = {
  لابنه: [
    { text: "ل", entries: [1] },
    { text: "ابن", entries: [0] },
    { text: "ه", entries: [2] },
  ],
  "l'homme": [
    { text: "l'", entries: [1] },
    { text: "homme", entries: [0] },
  ],
}

const open = async (word: keyof typeof REPLIES, dir: "ltr" | "rtl", byPad = false) => {
  document.documentElement.dir = dir
  const segments = REPLIES[word]
  const reply: LookupReply = {
    ok: true,
    languages: [],
    paused: [],
    tried: [],
    lang: "xx_en",
    server: undefined,
    sources: [],
    labels: { m: { name: "masculine" }, f: { name: "feminine" } },
    entries: segments.map((_, index) => {
      const part = segments.find(({ entries }) => entries[0] === index)
      return {
        lemma: part?.text ?? "",
        pos: "X",
        labels: ["m", "old", "f"],
        senses: [{ glosses: ["a meaning"] }],
      }
    }),
    segments,
  }
  const target = document.body.appendChild(document.createElement("div"))
  const app = mount(Popover, {
    target,
    props: {
      word,
      anchor: { top: 10, bottom: 30, left: 10, right: 50 },
      dark: false,
      byPad,
      shownIpa: { on: true, off: [] },
      shownLabels: { on: true, off: [] },
      markStyle: "background",
      highlight: undefined,
      marks: undefined,
      search: () => Promise.resolve(reply),
      follow: () => Promise.resolve(reply),
      shown: () => {},
    } as never,
  })
  mounted.push(() => void unmount(app))
  await vi.waitFor(() => {
    flushSync()
    expect(target.querySelector("[role=tab]")).not.toBeNull()
  })
  const tabs = () => [...target.querySelectorAll<HTMLElement>("[role=tab]")]
  return {
    popover: target.querySelector<HTMLElement>("[role=dialog]")!,
    /** The parts as they lie on the screen, from the left. */
    fromLeft: () =>
      tabs()
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .map((tab) => tab.textContent!.trim()),
    picked: () =>
      tabs()
        .find((tab) => tab.ariaSelected === "true")
        ?.textContent!.trim(),
    press: (code: string) => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { code, key: code.at(-1)!.toLowerCase(), bubbles: true }),
      )
      flushSync()
    },
  }
}

it.each(["ltr", "rtl"] as const)(
  "shows an Arabic word's parts from right to left on a %s page",
  async (dir) => {
    const { popover, fromLeft } = await open("لابنه", dir)
    expect(getComputedStyle(popover).direction).toBe("ltr")
    expect(fromLeft()).toEqual(["ه", "ابن", "ل"])
  },
)

it.each(["ltr", "rtl"] as const)(
  "shows a French word's parts from left to right on a %s page",
  async (dir) => {
    const { popover, fromLeft } = await open("l'homme", dir)
    expect(getComputedStyle(popover).direction).toBe("ltr")
    expect(fromLeft()).toEqual(["l'", "homme"])
  },
)

it("goes to the part on the left with A, and on the right with D", async () => {
  const { picked, press } = await open("لابنه", "rtl")
  expect(picked()).toBe("ابن")
  press("KeyA")
  expect(picked()).toBe("ه")
  press("KeyD")
  press("KeyD")
  expect(picked()).toBe("ل")
})

it.each([
  [false, ["A", "D"]],
  [true, ["LB", "RB"]],
])("names what steps between the parts, opened by a gamepad: %s", async (byPad, names) => {
  const { popover } = await open("l'homme", "ltr", byPad)
  expect([...popover.querySelectorAll("[data-slot=kbd]")].map((key) => key.textContent.trim())).toEqual(names)
})

it("goes through the tags that have an explanation, and past the last one closes it", async () => {
  const { popover } = await open("l'homme", "ltr", true)
  const explained = () =>
    [...popover.querySelectorAll("[role=tooltip]:not(.invisible)")].map((tip) => tip.textContent.trim())
  for (const [step, names] of [
    [1, ["masculine"]],
    [1, ["feminine"]],
    [-1, ["masculine"]],
    [1, ["feminine"]],
    [1, []],
  ] as const) {
    openControls()!.stepTag(step)
    await vi.waitFor(() => {
      flushSync()
      expect(explained()).toEqual(names)
    })
  }
})

it("closes an explanation the mouse holds open too, when stepping on and going back", async () => {
  const { popover } = await open("l'homme", "ltr", true)
  const explained = () =>
    [...popover.querySelectorAll("[role=tooltip]:not(.invisible) > :first-child")].map((tip) =>
      tip.textContent.trim(),
    )
  const [first] = popover.querySelectorAll<HTMLElement>("button[data-label]")
  const settle = (names: Array<string>) =>
    vi.waitFor(() => {
      flushSync()
      expect(explained()).toEqual(names)
    })
  first!.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }))
  await settle(["masculine"])
  openControls()!.stepTag(1)
  await settle(["feminine"])
  first!.dispatchEvent(new PointerEvent("pointerleave"))
  first!.click()
  await settle(["masculine", "feminine"])
  expect(openControls()!.closeTag()).toBe(true)
  await settle([])
  expect(openControls()!.closeTag()).toBe(false)
})

const HOME = "lv_en https://home.example"
const PUBLIC = "lv_en https://public.example"

/** A miss in a private place, where the public server is held back until it is picked. */
const openPrivate = async (reply: Partial<LookupReply>, languages = [HOME, PUBLIC]) => {
  const search = vi.fn((key?: string) =>
    Promise.resolve({
      ok: true,
      languages: languages.map((route) => {
        const [lang = "", url = ""] = route.split(" ")
        return { key: route, lang, url, name: url.slice(8, 12), serverName: url }
      }),
      paused: [],
      held: [PUBLIC],
      tried: [key ?? HOME],
      lang: undefined,
      server: undefined,
      sources: [],
      labels: {},
      entries: [],
      ...(key === undefined ? reply : {}),
    } as LookupReply),
  )
  const target = document.body.appendChild(document.createElement("div"))
  const app = mount(Popover, {
    target,
    props: {
      word: "vista",
      anchor: { top: 10, bottom: 30, left: 10, right: 50 },
      dark: false,
      shownIpa: { on: true, off: [] },
      shownLabels: { on: true, off: [] },
      markStyle: "background",
      highlight: undefined,
      marks: undefined,
      search,
      follow: search,
      shown: () => {},
    } as never,
  })
  mounted.push(() => void unmount(app))
  const shows = (text: string) =>
    vi.waitFor(() => {
      flushSync()
      expect(target.textContent).toContain(text)
    })
  await shows("other servers are not asked")
  return { target, search, shows }
}

it("asks a server held back in a private place only by a click, never by a key", async () => {
  const { target, search } = await openPrivate({})
  // As Z and C do, which only take real key presses.
  openControls()!.stepLanguage(1)
  openControls()!.stepLanguage(-1)
  flushSync()
  expect(search).toHaveBeenCalledTimes(1)
  target.querySelector<HTMLElement>(`[data-code="${PUBLIC}"]`)!.click()
  await vi.waitFor(() => {
    flushSync()
    expect(search).toHaveBeenLastCalledWith(PUBLIC, "vista", true)
    expect(target.textContent).not.toContain("other servers are not asked")
  })
})

it("does not release a word to a server that did not show as held back", async () => {
  const { target, search } = await openPrivate({ held: [HOME], tried: [] })
  target.querySelector<HTMLElement>(`[data-code="${PUBLIC}"]`)!.click()
  await vi.waitFor(() => expect(search).toHaveBeenLastCalledWith(PUBLIC, "vista", false))
})

it("offers the held back server when nothing could be asked", async () => {
  const { target, shows } = await openPrivate({ tried: [] }, [PUBLIC])
  await shows("vista was not looked up.")
  expect(target.querySelectorAll("[data-code]")).toHaveLength(1)
})
