import { expect, it } from "vitest"
import { registerCyrillicFont } from "./cyrillic-font"

const VOWELS = [..."аеиоуыэюяёіїєАЕИОУЫЭЮЯЁІЇЄ"]

it("puts the stress mark over every Cyrillic vowel, in each weight the popover uses", async () => {
  registerCyrillicFont()
  registerCyrillicFont()
  expect([...document.fonts].filter((face) => face.family.includes("Dict Cyrillic"))).toHaveLength(1)

  const canvas = document.createElement("canvas").getContext("2d")!
  for (const weight of [400, 500, 600]) {
    const font = `${weight} 100px "Dict Cyrillic"`
    expect(await document.fonts.load(font, "а\u0301")).toHaveLength(1)
    canvas.font = font
    for (const vowel of VOWELS) {
      const plain = canvas.measureText(vowel)
      const stressed = canvas.measureText(`${vowel}\u0301`)
      expect(Math.abs(stressed.width - plain.width), vowel).toBeLessThan(3)
      // An accent leans a little past a narrow letter, like і, but not past where the next one starts by much.
      expect(stressed.actualBoundingBoxRight, vowel).toBeLessThan(plain.width + 10)
      // As high for і, whose dot it replaces.
      expect(stressed.actualBoundingBoxAscent, vowel).toBeGreaterThanOrEqual(plain.actualBoundingBoxAscent)
    }
  }
})
