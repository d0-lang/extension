import { mount, unmount } from "svelte"
import { afterEach, expect, it, onTestFinished } from "vitest"
import type { EntryForm } from "$lib/dict/types"
import EntryList from "./EntryList.svelte"

afterEach(() => document.body.replaceChildren())

/** The form lines of an entry with `forms`, each as its text and how many recordings it plays. */
const linesOf = (forms: Array<EntryForm>) => {
  const target = document.body.appendChild(document.createElement("div"))
  const app = mount(EntryList, {
    target,
    props: {
      entries: [{ lemma: "рука́", pos: "NOUN", forms, senses: [{ glosses: ["hand"] }] }],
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
  return [...target.querySelectorAll("[data-form]")].map((line) => [
    line.querySelector("p")!.textContent!.replace(/\s+/g, " ").trim(),
    line.querySelectorAll("button[aria-label]").length,
  ])
}

const url = "https://upload.wikimedia.org/wikipedia/commons/a/ab/r.ogg"

it("shows forms a server sends with one spelling or one recording", () => {
  const spelled = { text: "руки́", pron: { ipa: ["[rʊˈkʲi]"] } }
  expect(linesOf([spelled, spelled])).toHaveLength(1)
  const played = (text: string) => ({ text, pron: { audio: [{ url }] } })
  expect(linesOf([played("руки́"), played("ру́ки")])).toEqual([["руки́ / ру́ки", 2]])
})
