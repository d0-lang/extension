import { okAsync, ResultAsync } from "neverthrow"
import { expect, it, vi } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { VIDEO_HOST } from "../video/player"
import type { SiteFiles } from "./sites"
import { watchSiteFiles } from "./watch"

const FIXTURE = "/src/entrypoints/content/files/fixtures/ard.ttml"

const ctx = { isValid: true, onInvalidated: () => {} } as unknown as ContentScriptContext

const site: SiteFiles = {
  id: "ard",
  hosts: /./u,
  file: /\/fixtures\/ard\.ttml$/u,
  format: "ttml",
  isOn: () => true,
  host: { ...VIDEO_HOST, ownSubtitles: ".own" },
}

/** `site`'s files, watched from the start. */
const watching = (watched: SiteFiles) => {
  const files = watchSiteFiles(ctx, watched)
  files.watch(true)
  return files
}

it("reads nothing while off, and once on, the latest file the page loaded meanwhile", async () => {
  const requests = vi.spyOn(window, "fetch")
  const asked = () => requests.mock.calls.filter(([url]) => String(url).includes("ard.ttml")).length
  const files = watchSiteFiles(ctx, { ...site, file: /\/fixtures\/ard\.ttml\?(?:off|later)$/u })
  await fetch(`${FIXTURE}?off`)
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(asked()).toBe(1)
  files.watch(true)
  await vi.waitFor(() => expect(files.track()).toBeDefined())
  expect(asked()).toBe(2)
  files.watch(false)
  await fetch(`${FIXTURE}?later`)
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(asked()).toBe(3)
  files.watch(true)
  await vi.waitFor(() => expect(asked()).toBe(4))
  requests.mockRestore()
})

it("stops a read when turned off, and reads that file again once on", async () => {
  const signals: Array<AbortSignal> = []
  const files = watching({
    ...site,
    file: /\/pieces\/stopped\.vtt\?\d$/u,
    format: "webvtt",
    wholeFile: () => ({
      name: "stopped",
      text: (signal) => {
        signals.push(signal)
        return signals.length === 1
          ? ResultAsync.fromPromise(
              new Promise<string>((_, reject) =>
                signal.addEventListener("abort", () => reject(signal.reason)),
              ),
              () => new Error("stopped"),
            )
          : okAsync("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHola\n")
      },
    }),
  })
  await fetch("/pieces/stopped.vtt?1")
  await vi.waitFor(() => expect(signals).toHaveLength(1))
  // Another piece of the same file, as on RTVE, which needs no read of its own.
  await fetch("/pieces/stopped.vtt?2")
  await new Promise((resolve) => setTimeout(resolve, 200))
  files.watch(false)
  expect(signals[0]?.aborted).toBe(true)
  files.watch(true)
  await vi.waitFor(() => expect(files.track()?.cues[0]?.text).toBe("Hola"))
  expect(signals).toHaveLength(2)
})

it("reads the subtitle file once the page loads it", async () => {
  const files = watching(site)
  expect(files.track()).toBeUndefined()
  await fetch(FIXTURE)
  await vi.waitFor(() => expect(files.track()).toBeDefined())
  expect(files.track()).toEqual({
    lang: "de",
    cues: [
      { startMs: 5080, endMs: 6200, text: "Guten Abend!", styles: [{ color: "#00ffff", from: 0, to: 12 }] },
    ],
    fast: false,
  })
})

it("leaves files that are not the site's", async () => {
  const files = watching({ ...site, file: /\/subtitle\// })
  await fetch(FIXTURE)
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(files.track()).toBeUndefined()
})

it("reads a WebVTT file in the language its address names", async () => {
  const files = watching({
    ...site,
    file: /_st_VO-ANG_1\.vtt$/u,
    format: "webvtt",
    lang: (url) => (url.includes("VO-ANG") ? "en" : undefined),
  })
  await fetch("/src/entrypoints/content/files/fixtures/dackel_st_VO-ANG_1.vtt")
  await vi.waitFor(() => expect(files.track()).toBeDefined())
  expect(files.track()).toEqual({
    lang: "en",
    cues: [{ startMs: 1000, endMs: 3000, text: "Dachshunds are not only trendy\nin Germany at the moment." }],
    fast: false,
  })
})

it("reads the whole file once for all of its pieces", async () => {
  const text = vi.fn(() => okAsync("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHola\n"))
  const files = watching({
    ...site,
    file: /\/pieces\/es\/s_\d+\.m4s$/u,
    format: "webvtt",
    wholeFile: () => ({ name: "es", text }),
    lang: () => "es",
  })
  await fetch("/pieces/es/s_1.m4s")
  await fetch("/pieces/es/s_2.m4s")
  await vi.waitFor(() => expect(files.track()).toBeDefined())
  expect(files.track()?.cues).toEqual([{ startMs: 1000, endMs: 2000, text: "Hola" }])
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(text).toHaveBeenCalledOnce()
})

it("reads a file that failed again only when the player asks for it again, not on its own request", async () => {
  const requests = vi.spyOn(window, "fetch")
  // Like ARD's, it matches the extension's own request too, which then has to be told apart.
  const files = watching({ ...site, file: /\/missing\.ttml/u })
  const asked = () =>
    requests.mock.calls.filter(([url]) => /\/missing\.ttml(?:#|$)/u.test(String(url))).length
  await fetch("/missing.ttml")
  await vi.waitFor(() => expect(asked()).toBe(2))
  await new Promise((resolve) => setTimeout(resolve, 500))
  expect(asked()).toBe(2)
  await fetch("/missing.ttml")
  await vi.waitFor(() => expect(asked()).toBe(4))
  await new Promise((resolve) => setTimeout(resolve, 500))
  expect(asked()).toBe(4)
  expect(files.track()).toBeUndefined()
  requests.mockRestore()
})

it("reads the file the player asked for last, when it asks for two at once", async () => {
  const requests = vi.spyOn(window, "fetch")
  const files = watching({ ...site, file: /\/fixtures\/ard\.ttml\?(?:first|second)$/u })
  const asked = (file: string) =>
    requests.mock.calls.filter(([url]) => new URL(String(url), location.href).search === `?${file}`).length
  await Promise.all([fetch(`${FIXTURE}?first`), fetch(`${FIXTURE}?second`)])
  await vi.waitFor(() => expect(files.track()).toBeDefined())
  await new Promise((resolve) => setTimeout(resolve, 500))
  // The first is read too unless the page lists it after the second, which it may, as they finish together.
  expect(asked("first")).toBeLessThanOrEqual(2)
  expect(asked("second")).toBe(2)
  requests.mockRestore()
})

const askAgain = (wait: number) => async () => {
  const pending: Array<() => void> = []
  const vtt = (line: string) => `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${line}\n`
  let firstA = true
  const files = watching({
    ...site,
    file: /\/pieces\/[ab]\.vtt$/u,
    format: "webvtt",
    wholeFile: (url) => ({
      name: url,
      text: () => {
        const line = url.endsWith("a.vtt") ? "A" : "B"
        if (line === "A" && firstA) {
          firstA = false
          return ResultAsync.fromSafePromise(
            new Promise<string>((resolve) => pending.push(() => resolve(vtt(line)))),
          )
        }
        return okAsync(vtt(line))
      },
    }),
  })
  const shown = () => files.track()?.cues[0]?.text
  await fetch("/pieces/a.vtt")
  await vi.waitFor(() => expect(pending).toHaveLength(1))
  await fetch("/pieces/b.vtt")
  await vi.waitFor(() => expect(shown()).toBe("B"))
  await new Promise((resolve) => setTimeout(resolve, wait))
  await fetch("/pieces/a.vtt")
  await vi.waitFor(() => expect(shown()).toBe("A"))
  pending[0]?.()
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(shown()).toBe("A")
}

it("reads the file the player asks for again while an older read of it goes on", askAgain(200))
it("reads the file the player asks for again right after it asked for another", askAgain(0))
