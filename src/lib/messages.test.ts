import { afterEach, describe, expect, it, vi } from "vitest"
import { fromUnknown } from "./dict/errors"
import { isShownLookupMessage, reportRoute, sendShownLookup, type LookupReply } from "./messages"

const URL_ = "https://dict.example"

const reply = (lang: string | undefined, entries: number): LookupReply => ({
  ok: true,
  languages: [],
  paused: [],
  tried: [`de_en ${URL_}`, `fr_en ${URL_}`],
  lang,
  server: lang === undefined ? undefined : URL_,
  sources: [],
  labels: {},
  entries: Array.from({ length: entries }, () => ({ lemma: "va", pos: "VERB", senses: [] })),
})

describe("reportRoute", () => {
  it("is the route that answered", () => {
    expect(reportRoute(reply("fr_en", 1))).toEqual({ lang: "fr_en", url: URL_ })
  })

  it("is the route ranked first when none answered, so a missing word can be reported", () => {
    expect(reportRoute(reply(undefined, 0))).toEqual({ lang: "de_en", url: URL_ })
  })

  it("is unset when the lookup failed", () => {
    expect(
      reportRoute({ ok: false, languages: [], paused: [], tried: [], error: fromUnknown("offline") }),
    ).toBeUndefined()
  })
})

describe("sendShownLookup", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  /** The message for `shown`, as it arrives after the browser wrote it as JSON. */
  const sent = (shown: LookupReply): unknown => {
    const sendMessage = vi.fn(async (_message: unknown) => {})
    vi.stubGlobal("browser", { runtime: { sendMessage } })
    sendShownLookup("va", shown)
    expect(sendMessage).toHaveBeenCalledOnce()
    return JSON.parse(JSON.stringify(sendMessage.mock.calls[0]![0])) as unknown
  }

  it("says which word, language and server the popover shows", () => {
    const message = sent(reply("fr_en", 1))
    expect(message).toEqual({
      type: "lookup:shown",
      lookup: { word: "va", lang: "fr_en", server: URL_ },
    })
    expect(isShownLookupMessage(message)).toBe(true)
  })

  it("says there is nothing to report when every server was held back, or the lookup failed", () => {
    const held: LookupReply = { ...reply(undefined, 0), tried: [], held: [`de_en ${URL_}`] }
    const failed: LookupReply = {
      ok: false,
      languages: [],
      paused: [],
      tried: [`de_en ${URL_}`],
      error: fromUnknown("offline"),
    }
    for (const message of [sent(held), sent(failed)]) {
      expect(message).toEqual({ type: "lookup:shown" })
      expect(isShownLookupMessage(message)).toBe(true)
    }
  })
})
