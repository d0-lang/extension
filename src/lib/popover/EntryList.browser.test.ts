import { mount, unmount } from "svelte"
import { afterEach, expect, it, onTestFinished } from "vitest"
import type { EntryForm } from "$lib/dict/types"
import EntryList from "./EntryList.svelte"

afterEach(() => document.body.replaceChildren())

/** The list with one entry, `рука́` with `forms`. */
const shown = (forms: Array<EntryForm>, labels: Array<string> = []) => {
  const target = document.body.appendChild(document.createElement("div"))
  const app = mount(EntryList, {
    target,
    props: {
      entries: [{ lemma: "рука́", pos: "NOUN", forms, labels, senses: [{ glosses: ["hand"] }] }],
      language: "ru_en",
      server: undefined,
      labels: {},
      showIpa: true,
      showLabels: true,
      audio: {} as never,
      follow: () => {},
    },
  })
  onTestFinished(() => void unmount(app))
  return target
}

/** The form lines of an entry with `forms`, each as its text and how many recordings it plays. */
const linesOf = (forms: Array<EntryForm>) =>
  [...shown(forms).querySelectorAll("[data-form]")].map((line) => [
    line.querySelector("p")!.textContent!.replace(/\s+/g, " ").trim(),
    line.querySelectorAll("button[aria-label]").length,
  ])

const url = "https://upload.wikimedia.org/wikipedia/commons/a/ab/r.ogg"

it("shows forms a server sends with one spelling or one recording", () => {
  const spelled = { text: "руки́", pron: { ipa: ["[rʊˈkʲi]"] } }
  expect(linesOf([spelled, spelled])).toHaveLength(1)
  const played = (text: string) => ({ text, pron: { audio: [{ url }] } })
  expect(linesOf([played("руки́"), played("ру́ки")])).toEqual([["руки́ / ру́ки", 2]])
})

it("shows a label a server sends twice", () => {
  const twice = shown([{ text: "руки́", labels: ["gen sg", "gen sg"] }], ["f", "f", "gen sg"])
  expect(twice.querySelector("[data-form] p")!.textContent).toContain("gen sg")
  expect(twice.querySelector("h2")!.parentElement!.textContent).toContain("f")
})

it("has the word on the page above the headword", () => {
  const [form, headword] = shown([{ text: "ру́ки", labels: ["gen sg"] }]).querySelectorAll("[data-form], h2")
  expect(form!.textContent).toContain("ру́ки")
  expect(headword!.textContent).toContain("рука́")
})

it("plays a form's recording with the key where the headword has none", () => {
  const list = shown([{ text: "руки́" }, { text: "ру́ки", pron: { audio: [{ url }] } }])
  expect(list.querySelector<HTMLElement>("[data-audio]")!.dataset.audio).toBe(url)
  expect(list.querySelector("[data-form] button")!.getAttribute("title")).toContain("ру́ки (E)")
})
