import { describe, expect, it } from "vitest"
import type { LastLookup } from "./storage"
import { wordReportLink } from "./report-link"

const lookup: LastLookup = { word: "Mutter", lang: "de_en", server: "https://dict.example" }

describe("wordReportLink", () => {
  it("keeps the query the URL has, and adds word, lang and client, encoded", () => {
    const url = wordReportLink(
      "https://example.org/report?form=word&x=a%20b#top",
      { word: "für & mich", lang: "de_en" },
      "0.6.0",
    )
    expect(url?.href).toBe(
      "https://example.org/report?form=word&x=a+b&word=f%C3%BCr+%26+mich&lang=de_en&client=dadict%2F0.6.0#top",
    )
    expect([...(url?.searchParams.keys() ?? [])]).toEqual(["form", "x", "word", "lang", "client"])
  })

  it("matches the protocol's example", () => {
    expect(wordReportLink("https://example.org/report?form=word", lookup, "0.6.0")?.href).toBe(
      "https://example.org/report?form=word&word=Mutter&lang=de_en&client=dadict%2F0.6.0",
    )
  })

  it("opens nothing but https", () => {
    expect(wordReportLink("http://example.org/report", lookup, "0.6.0")).toBeUndefined()
    expect(wordReportLink("javascript:alert(1)", lookup, "0.6.0")).toBeUndefined()
  })
})
