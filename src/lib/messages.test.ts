import { describe, expect, it } from "vitest"
import { fromUnknown } from "./dict/errors"
import { reportRoute, type LookupReply } from "./messages"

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
