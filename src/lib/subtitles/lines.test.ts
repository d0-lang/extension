import { describe, expect, it } from "vitest"
import { oneLine } from "./lines"

describe("oneLine", () => {
  it("joins lines with a space, or nothing between wide characters", () => {
    expect(oneLine({ text: "Ala ma\nkota" }).text).toBe("Ala ma kota")
    expect(oneLine({ text: "今日は\nいい天気" }).text).toBe("今日はいい天気")
  })

  it("keeps a new speaker's line apart", () => {
    expect(oneLine({ text: "- Tak?\n- Nie.\nNa pewno" }).text).toBe("- Tak?\n- Nie. Na pewno")
    expect(oneLine({ text: "Tak?\n>> Nie." }).text).toBe("Tak?\n>> Nie.")
  })

  it("moves styles and readings with their text", () => {
    const joined = oneLine({
      text: "今日は\n天気\nいい",
      styles: [{ from: 4, to: 6, italic: true }],
      ruby: [{ from: 4, to: 6, text: "てんき" }],
    })
    expect(joined.text).toBe("今日は天気いい")
    expect(joined.styles).toEqual([{ from: 3, to: 5, italic: true }])
    expect(joined.ruby).toEqual([{ from: 3, to: 5, text: "てんき" }])
    const spaced = oneLine({ text: "Ala\nma kota", styles: [{ from: 4, to: 6, bold: true }] })
    expect(spaced.styles).toEqual([{ from: 4, to: 6, bold: true }])
  })

  it("leaves one line as it is", () => {
    const styled = { text: "Ala ma kota" }
    expect(oneLine(styled)).toBe(styled)
  })
})
