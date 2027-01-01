import { expect, it } from "vitest"
import type { EntryForm, LookupEntry } from "$lib/dict/types"
import { formLines, headwordLabels } from "./forms"

const entry = (labels: Array<string>, forms?: Array<EntryForm>): LookupEntry => ({
  lemma: "рука́",
  pos: "NOUN",
  labels,
  ...(forms === undefined ? {} : { forms }),
  senses: [{ glosses: ["hand"] }],
})

const hand = entry(
  ["f", "inan", "gen sg", "nom/acc pl"],
  [
    { text: "руки́", labels: ["gen sg"] },
    { text: "ру́ки", labels: ["nom/acc pl"] },
  ],
)

it("leaves the headword the labels no form has", () => {
  expect(headwordLabels(hand)).toEqual(["f", "inan"])
  expect(headwordLabels(entry(["f", "gen sg"]))).toEqual(["f", "gen sg"])
})

it("gives forms with labels of their own a line each", () => {
  expect(
    formLines(hand, true, true).map(({ forms, labels }) => [forms.map(({ text }) => text), labels]),
  ).toEqual([
    [["руки́"], ["gen sg"]],
    [["ру́ки"], ["nom/acc pl"]],
  ])
})

it("puts forms with the same labels on one line", () => {
  const both = entry(
    ["nom pl"],
    [
      { text: "о́кна", labels: ["nom pl"] },
      { text: "окна́", labels: ["nom pl"] },
    ],
  )
  expect(formLines(both, true, true).map(({ forms }) => forms.length)).toEqual([2])
  // Without labels nothing tells `руки́` and `ру́ки` apart.
  expect(formLines(hand, true, false).map(({ forms, labels }) => [forms.length, labels])).toEqual([[2, []]])
})

it("leaves out a form that only repeats the word", () => {
  const plural = entry(["pl"], [{ text: "Mütter", labels: ["pl"], pron: { ipa: ["/ˈmʏtɐ/"] } }])
  expect(formLines(plural, true, false)).toHaveLength(1)
  expect(formLines(plural, false, true)).toHaveLength(1)
  expect(formLines(plural, false, false)).toEqual([])
  expect(formLines(entry([], [{ text: "ging", gloss: "went" }]), false, false)).toHaveLength(1)
  expect(formLines(entry([]), true, true)).toEqual([])
})
