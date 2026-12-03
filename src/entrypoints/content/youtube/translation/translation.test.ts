import { CAPTION_TRACKS_EVENT, type CaptionTracks } from "$lib/captions"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import type { Track } from "../track"
import { youtubeTranslation } from "./translation"

const VIDEO = "XwI2ku2_7rU"
const CHANNEL = "UCGhudK3AIG152KrfURCSb2Q"

const main: Track = {
  videoId: VIDEO,
  url: `https://www.youtube.com/api/timedtext?v=${VIDEO}&lang=ja&pot=token&fmt=json3`,
  lang: "ja",
  translatedFrom: undefined,
  asr: false,
  cues: [],
  fast: false,
  long: false,
  json3: { events: [] },
}

const zh = { lang: "zh", name: "", label: "Chinese" }
const en = { lang: "en", name: "", label: "English" }
const ja = { lang: "ja", name: "", label: "Japanese" }

const answer = JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "Hello" }] }] })

/** Storage as the browser keeps it, telling listeners of each change. */
const fakeStorage = (stored: Record<string, unknown>) => {
  const listeners = new Set<(changes: Record<string, unknown>) => void>()
  return {
    stored,
    local: {
      get: async (key: string) => ({ [key]: stored[key] }),
      set: async (items: Record<string, unknown>) => {
        Object.assign(stored, items)
        for (const listener of listeners) {
          listener(Object.fromEntries(Object.keys(items).map((key) => [key, { newValue: items[key] }])))
        }
      },
    },
    onChanged: {
      addListener: (listener: (changes: Record<string, unknown>) => void) => listeners.add(listener),
      removeListener: (listener: (changes: Record<string, unknown>) => void) => listeners.delete(listener),
    },
  }
}

const ctx = () => {
  const controller = new AbortController()
  return {
    ctx: { signal: controller.signal, onInvalidated: () => {} } as unknown as ContentScriptContext,
    stop: () => controller.abort(),
  }
}

const report = (tracks: CaptionTracks) =>
  window.dispatchEvent(new CustomEvent(CAPTION_TRACKS_EVENT, { detail: JSON.stringify(tracks) }))

/** Lets storage reads and the fetch settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("youtubeTranslation", () => {
  let storage: ReturnType<typeof fakeStorage>
  let context: ReturnType<typeof ctx>

  beforeEach(() => {
    storage = fakeStorage({})
    vi.stubGlobal("browser", { storage: storage })
    // Both worlds share the page's window, which the events go through.
    vi.stubGlobal("window", new EventTarget())
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(answer)),
    )
    context = ctx()
  })

  afterEach(() => {
    context.stop()
    vi.unstubAllGlobals()
  })

  it("offers the creator's tracks in other languages, with none picked", async () => {
    const translation = youtubeTranslation(context.ctx)
    await settle()
    report({ videoId: VIDEO, channelId: CHANNEL, tracks: [zh, en, ja] })
    expect(translation.choiceFor(main)).toMatchObject({ offer: [zh, en], picked: undefined })
    expect(translation.trackFor(main)).toBeUndefined()
  })

  it("loads a picked track and keeps it for the channel", async () => {
    const translation = youtubeTranslation(context.ctx)
    await settle()
    report({ videoId: VIDEO, channelId: CHANNEL, tracks: [zh, en, ja] })
    translation.pick(main, en)
    expect(translation.choiceFor(main).picked).toEqual(en)
    expect(translation.trackFor(main)).toBeUndefined()
    await settle()
    expect(translation.trackFor(main)).toMatchObject({ lang: "en", cues: [{ text: "Hello" }] })
    expect(storage.stored.youtubeTranslations).toEqual({ [CHANNEL]: "en" })
  })

  it("starts the channel's next video with the track picked last", async () => {
    storage.stored.youtubeTranslations = { [CHANNEL]: "zh" }
    const translation = youtubeTranslation(context.ctx)
    await settle()
    report({ videoId: VIDEO, channelId: CHANNEL, tracks: [zh, en, ja] })
    expect(translation.choiceFor(main).picked).toEqual(zh)
  })

  it("turns off and forgets the channel's pick", async () => {
    storage.stored.youtubeTranslations = { [CHANNEL]: "en", other: "de" }
    const translation = youtubeTranslation(context.ctx)
    await settle()
    report({ videoId: VIDEO, channelId: CHANNEL, tracks: [zh, en, ja] })
    translation.pick(main, undefined)
    expect(translation.choiceFor(main).picked).toBeUndefined()
    await settle()
    expect(translation.choiceFor(main).picked).toBeUndefined()
    expect(storage.stored.youtubeTranslations).toEqual({ other: "de" })
  })

  it("keeps a pick for the video alone when its channel is not known", async () => {
    const translation = youtubeTranslation(context.ctx)
    await settle()
    report({ videoId: VIDEO, channelId: undefined, tracks: [zh, ja] })
    translation.pick(main, zh)
    expect(translation.choiceFor(main).picked).toEqual(zh)
    expect(storage.stored.youtubeTranslations).toBeUndefined()
  })

  it("notes a track that could not be had, and tries again when picked again", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 429 })),
    )
    const translation = youtubeTranslation(context.ctx)
    await settle()
    report({ videoId: VIDEO, channelId: CHANNEL, tracks: [zh, ja] })
    translation.pick(main, zh)
    translation.trackFor(main)
    await settle()
    expect(translation.choiceFor(main).failed(zh)).toBe(true)
    translation.pick(main, zh)
    expect(translation.choiceFor(main).failed(zh)).toBe(false)
  })
})
