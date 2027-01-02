import { expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { createLookup } from "./lookup"
import type { WordHit } from "./page/pick"

// A test cannot press Alt as the user does.
vi.mock("./page/user-input", () => ({ isFromUser: () => true }))
// Nor click as the user does.
vi.mock("./popover/keyboard", async (original) => ({
  ...(await original<typeof import("./popover/keyboard")>()),
  isUserKeep: () => true,
}))

/** A content script's context, which ends with `page`. */
const createContext = () => {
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
    setTimeout: (handler: () => void, ms: number) => window.setTimeout(handler, ms),
    requestAnimationFrame: (handler: () => void) =>
      window.requestAnimationFrame(() => page.signal.aborted || handler()),
  } as unknown as ContentScriptContext
  return { ctx, page }
}

const hitOnPage = (): WordHit => {
  document.body.textContent = "słowo"
  const range = document.createRange()
  range.selectNodeContents(document.body)
  const anchor = { top: 0, bottom: 0, left: 0, right: 0 }
  return { word: "słowo", anchor, element: document.body, range }
}

it("keeps an Escape that cancels a popover still opening from the page", async () => {
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
  })
  vi.stubGlobal("createShadowRootUi", () => new Promise(() => {}))
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const escape = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }))
  const hit = hitOnPage()
  subtitleOptions.lookUp(hit, "pl", false)
  expect(escape()).toBe(false)
  expect(escape()).toBe(true)
  page.abort()
})

it("draws the popover for a gamepad, larger", async () => {
  vi.stubGlobal("browser", {
    storage: {
      local: { get: async () => ({ textScale: 1.15, padTextScale: 1.75 }) },
      onChanged: { addListener: () => {} },
    },
    runtime: { sendMessage: () => new Promise(() => {}) },
  })
  let target: HTMLElement | undefined
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => {
        target = document.createElement("div")
        onMount(target)
      },
      remove: () => {},
    }),
  )
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const hit = hitOnPage()
  for (const [byPad, scale] of [
    [true, "1.75"],
    [false, "1.15"],
  ] as const) {
    target = undefined
    subtitleOptions.lookUp(hit, "pl", byPad)
    await vi.waitFor(() => expect(target).toBeDefined())
    const popover = target!.querySelector<HTMLElement>("[role=dialog]")!
    expect(popover.style.getPropertyValue("--popover-scale")).toBe(scale)
  }
  page.abort()
})

it("opens a piece cut across two words on the one pointed at", async () => {
  const entry = (lemma: string, gloss: string) => ({ lemma, pos: "X", senses: [{ glosses: [gloss] }] })
  const answers: Record<string, object> = {
    はま: {
      entries: [{ ...entry("は", "topic"), match: ["はまだ"] }, entry("まだ", "still")],
      segments: [
        { text: "は", entries: [0] },
        { text: "まだ", entries: [1], word: 1 },
      ],
    },
  }
  const asked: Array<string> = []
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
    runtime: {
      sendMessage: async ({ type, word }: { type: string; word: string }) => {
        if (type !== "lookup:request") {
          return undefined
        }
        asked.push(word)
        const found = {
          ok: true,
          languages: [],
          paused: [],
          tried: [],
          lang: "ja_en",
          sources: [],
          labels: {},
        }
        return { ...found, ...answers[word] }
      },
    },
  })
  let target: HTMLElement | undefined
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => onMount((target = document.createElement("div"))),
      remove: () => {},
    }),
  )
  document.body.textContent = "彼はまだ来ない"
  const over = (start: number, end: number) => {
    const range = document.createRange()
    range.setStart(document.body.firstChild!, start)
    range.setEnd(document.body.firstChild!, end)
    return range
  }
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const marks = () => [...CSS.highlights.values()].flatMap((highlight) => [...highlight].map(String))
  const { left, right, top, bottom } = over(2, 3).getBoundingClientRect()
  const onMa = { clientX: (left + right) / 2, clientY: (top + bottom) / 2 }
  window.dispatchEvent(new PointerEvent("pointerdown", onMa))
  for (const [byPad, word, gloss, other] of [
    [false, "まだ", "still", "topic"],
    // The first letter, wherever the pointer was left.
    [true, "は", "topic", "still"],
  ] as const) {
    const anchor = { top: 0, bottom: 0, left: 0, right: 0 }
    subtitleOptions.lookUp({ word: "はま", anchor, element: document.body, range: over(1, 3) }, "ja", byPad)
    await vi.waitFor(() => expect(marks()).toEqual([word]))
    await vi.waitFor(() => expect(target?.textContent).toContain(gloss))
    expect(target!.textContent).not.toContain(other)
  }
  expect(asked).toEqual(["はま", "はま"])
  page.abort()
})

it("shows the word that took the shown one's place in the same text while Alt is held", async () => {
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
    runtime: { sendMessage: () => new Promise(() => {}) },
  })
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => onMount(document.createElement("div")),
      remove: () => {},
    }),
  )
  const { ctx, page } = createContext()
  document.body.textContent = "Hello there friend"
  const text = document.body.firstChild as Text
  const marks = () => [...CSS.highlights.values()].flatMap((highlight) => [...highlight].map(String))
  createLookup(ctx, { isEnabled: () => true })
  const first = document.createRange()
  first.setStart(text, 0)
  first.setEnd(text, 2)
  const { left, top, width, height } = first.getBoundingClientRect()
  window.dispatchEvent(
    new PointerEvent("pointermove", { clientX: left + width / 2, clientY: top + height / 2 }),
  )
  window.dispatchEvent(new KeyboardEvent("keydown", { code: "AltLeft", altKey: true }))
  await vi.waitFor(() => expect(marks()).toEqual(["Hello"]))
  text.data = "Goodbye now friend"
  await vi.waitFor(() => expect(marks()).toEqual(["Goodbye"]))
  page.abort()
})

it("asks again for a cut piece once another language is picked on a link followed from it", async () => {
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
    runtime: {
      sendMessage: async ({
        type,
        word,
        hints,
      }: {
        type: string
        word: string
        hints?: { pinned?: string }
      }) => {
        if (type !== "lookup:request") {
          return undefined
        }
        const lang = hints?.pinned ?? "ja_en"
        const languages = ["ja_en", "ja_ja"].map((code) => ({
          key: code,
          lang: code,
          name: code,
          serverName: "",
        }))
        const entry = (lemma: string, see?: Array<string>) => ({
          ...{ lemma, pos: "X" },
          senses: [{ glosses: [`${lemma} in ${lang}`], see }],
        })
        return {
          ...{ ok: true, languages, paused: [], tried: [], lang, sources: [], labels: {} },
          entries: word === "はま" ? [entry("は", ["わ"]), entry("まだ")] : [entry(word)],
          segments:
            word === "はま"
              ? [
                  { text: "は", entries: [0] },
                  { text: "まだ", entries: [1], word: 1 },
                ]
              : undefined,
        }
      },
    },
  })
  let target: HTMLElement | undefined
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => onMount((target = document.body.appendChild(document.createElement("div")))),
      remove: () => target?.remove(),
    }),
  )
  document.body.innerHTML = "<p>彼はまだ来ない</p>"
  const over = (start: number, end: number) => {
    const range = document.createRange()
    range.setStart(document.querySelector("p")!.firstChild!, start)
    range.setEnd(document.querySelector("p")!.firstChild!, end)
    return range
  }
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const anchor = { top: 0, bottom: 0, left: 0, right: 0 }
  const lookUp = (word: string, range: Range) =>
    subtitleOptions.lookUp({ word, anchor, element: document.body, range }, "ja", true)
  const press = async (name: string) => {
    const button = () =>
      [...target!.querySelectorAll<HTMLElement>("button, [role=link]")].find((el) =>
        el.textContent.includes(name),
      )
    await vi.waitFor(() => expect(button()).toBeDefined())
    button()!.click()
  }
  lookUp("はま", over(1, 3))
  await vi.waitFor(() => expect(target?.textContent).toContain("は in ja_en"))
  await press("は in ja_en")
  await vi.waitFor(() => expect(target!.textContent).toContain("わ in ja_en"))
  await press("ja_ja")
  await vi.waitFor(() => expect(target!.textContent).toContain("わ in ja_ja"))
  subtitleOptions.close()
  // On the word itself, as holding Alt gives it.
  lookUp("は", over(1, 2))
  await vi.waitFor(() => expect(target?.textContent).toContain("は in ja_ja"))
  page.abort()
})

it.each(["privateWindows", "privateLookups", "contextSites"])("asks again once %s changes", async (key) => {
  let changed: (changes: object) => void = () => {}
  const sendMessage = vi.fn(async (_message: unknown) => ({
    ok: true,
    languages: [],
    paused: [],
    tried: ["pl_en https://a.example"],
    sources: [],
    labels: {},
    entries: [],
  }))
  vi.stubGlobal("browser", {
    storage: {
      local: { get: async () => ({}) },
      onChanged: { addListener: (listener: typeof changed) => (changed = listener) },
    },
    runtime: { sendMessage },
  })
  const { ctx, page } = createContext()
  const { session } = createLookup(ctx, { isEnabled: () => true })
  const ask = () => session.search("słowo", null, undefined, undefined, "pl")
  await ask()
  await ask()
  expect(sendMessage).toHaveBeenCalledTimes(1)
  changed({ [key]: {} })
  await ask()
  expect(sendMessage).toHaveBeenCalledTimes(2)
  page.abort()
})

it("releases a word to a held back server only when it is clicked, and remembers that for the kept word alone", async () => {
  const HOME = "de_en https://home.example"
  const PUBLIC = "de_en https://public.example"
  const asked: Array<{ word: string; hints: object }> = []
  const stored: Record<string, unknown> = { ankiEnabled: true }
  vi.stubGlobal("browser", {
    extension: { inIncognitoContext: false },
    storage: {
      local: {
        get: async () => ({ ...stored }),
        set: async (values: object) => void Object.assign(stored, values),
      },
      onChanged: { addListener: () => {} },
    },
    runtime: {
      sendMessage: async ({
        type,
        word,
        hints,
      }: {
        type: string
        word: string
        hints: { release?: boolean }
      }) => {
        if (type !== "lookup:request") {
          return undefined
        }
        asked.push({ word, hints })
        const answer = { lang: "de_en", server: "https://public.example" }
        return {
          ok: true,
          languages: [HOME, PUBLIC].map((key, index) => {
            const [lang, url] = key.split(" ")
            return { key, lang, url, name: `de${index + 1}`, serverName: url }
          }),
          paused: [],
          held: [PUBLIC],
          tried: [hints.release === true ? PUBLIC : HOME],
          sources: [],
          labels: {},
          entries:
            hints.release === true ? [{ lemma: word, pos: "X", senses: [{ glosses: ["a meaning"] }] }] : [],
          ...(hints.release === true ? answer : {}),
        }
      },
    },
  })
  let target: HTMLElement | undefined
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => onMount((target = document.body.appendChild(document.createElement("div")))),
      remove: () => target?.remove(),
    }),
  )
  const { ctx, page } = createContext()
  const { subtitleOptions, session } = createLookup(ctx, { isEnabled: () => true })
  subtitleOptions.lookUp(hitOnPage(), "de", false)
  const shown = <T extends Element>(selector: string) =>
    vi.waitFor(() => {
      const found = target?.querySelector<T>(selector)
      expect(found).toBeTruthy()
      return found!
    })
  ;(await shown<HTMLElement>(`[data-code="${PUBLIC}"]`)).click()
  ;(await shown<HTMLElement>("[data-keep]")).click()
  expect(asked.at(-1)).toMatchObject({ word: "słowo", hints: { pinned: PUBLIC, release: true } })
  await vi.waitFor(() =>
    expect(Object.entries(stored).find(([key]) => key.startsWith("card:"))?.[1]).toMatchObject({
      released: true,
    }),
  )
  await session.search("inne", null, undefined, undefined, "de")
  expect(asked.at(-1)).toMatchObject({ word: "inne", hints: { pinned: undefined } })
  expect(asked.at(-1)?.hints).not.toHaveProperty("release")
  page.abort()
})

it("keeps a word's accent when another answer in its language has none, not one in another language", async () => {
  const PLAIN = "ru_en https://plain.example"
  const MISS = "ru_de https://miss.example"
  const UKRAINIAN = "uk_en https://uk.example"
  const SLOW = "ru_en https://slow.example"
  let answerSlow = () => {}
  const slow = new Promise<void>((resolve) => (answerSlow = resolve))
  vi.stubGlobal("browser", {
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: () => {} } },
    runtime: {
      sendMessage: async ({
        type,
        word,
        hints,
      }: {
        type: string
        word: string
        hints?: { pinned?: string }
      }) => {
        if (type !== "lookup:request") {
          return undefined
        }
        const key = hints?.pinned ?? "ru_en https://marks.example"
        if (key === SLOW) {
          await slow
        }
        const [lang, server] = key.split(" ")
        return {
          ok: true,
          languages: [PLAIN, MISS, UKRAINIAN, SLOW].map((route) => {
            const [code, url] = route.split(" ")
            return { key: route, lang: code, url, name: route, serverName: url }
          }),
          ...{ paused: [], tried: [key], sources: [], labels: {} },
          ...(key === MISS
            ? { entries: [] }
            : { lang, server, entries: [{ lemma: word, pos: "X", senses: [{ glosses: [`from ${key}`] }] }] }),
          ...(hints?.pinned === undefined || key === SLOW ? { marked: "руки́" } : {}),
        }
      },
    },
  })
  let target: HTMLElement | undefined
  vi.stubGlobal(
    "createShadowRootUi",
    async (_ctx: unknown, { onMount }: { onMount: (target: HTMLElement) => void }) => ({
      mount: () => onMount((target = document.body.appendChild(document.createElement("div")))),
      remove: () => target?.remove(),
    }),
  )
  document.body.innerHTML = `<p style="font: 20px Liberation Sans, Arial, sans-serif">руки</p>`
  const line = document.querySelector("p")!
  const range = document.createRange()
  range.selectNodeContents(line.firstChild!)
  const { ctx, page } = createContext()
  const { subtitleOptions } = createLookup(ctx, { isEnabled: () => true })
  const anchor = { top: 0, bottom: 0, left: 0, right: 0 }
  subtitleOptions.lookUp({ word: "руки", anchor, element: line, range }, "ru", false)
  await vi.waitFor(() => expect(line.textContent).toBe("руки́"))
  const pick = async (key: string, shown: string) => {
    await vi.waitFor(() => expect(target?.querySelector(`[data-code="${key}"]`)).toBeTruthy())
    target!.querySelector<HTMLElement>(`[data-code="${key}"]`)!.click()
    await vi.waitFor(() => expect(target!.textContent).toContain(shown))
  }
  await pick(PLAIN, `from ${PLAIN}`)
  expect(line.textContent).toBe("руки́")
  await pick(MISS, "No Russian entry")
  expect(line.textContent).toBe("руки́")
  // One picked before it answers too late to count.
  target!.querySelector<HTMLElement>(`[data-code="${SLOW}"]`)!.click()
  await pick(UKRAINIAN, `from ${UKRAINIAN}`)
  expect(line.textContent).toBe("руки")
  answerSlow()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(line.textContent).toBe("руки")
  page.abort()
})
