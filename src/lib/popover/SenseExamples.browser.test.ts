import { mount, unmount } from "svelte"
import { afterEach, describe, expect, it } from "vitest"
import SenseExamples from "./SenseExamples.svelte"

afterEach(() => document.body.replaceChildren())

describe("SenseExamples", () => {
  it("shows each example with its translation under it, and none when the server sent none", () => {
    const target = document.body.appendChild(document.createElement("div"))
    const app = mount(SenseExamples, {
      target,
      props: {
        examples: [
          { text: "Тебе нравится эта песня?", translation: "Do you like this song?" },
          { text: "Детям очень понравился зоопарк." },
        ],
      },
    })
    const [first, second] = [...target.querySelectorAll("li")].map((item) => [...item.querySelectorAll("p")])
    expect(first?.map((line) => line.textContent)).toEqual([
      "Тебе нравится эта песня?",
      "Do you like this song?",
    ])
    expect(first?.every((line) => line.dir === "auto")).toBe(true)
    expect(first?.[1]?.classList).toContain("text-muted-foreground")
    expect(second?.map((line) => line.textContent)).toEqual(["Детям очень понравился зоопарк."])
    unmount(app)
  })

  it("draws a stress mark over its letter, as in the headword", () => {
    const target = document.body.appendChild(document.createElement("div"))
    const app = mount(SenseExamples, { target, props: { examples: [{ text: "Мне нра́вится." }] } })
    expect(target.querySelector(".dict-stress")?.textContent).toBe("а")
    unmount(app)
  })
})
