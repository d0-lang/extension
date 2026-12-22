import { flushSync, mount, unmount } from "svelte"
import { afterEach, describe, expect, it, vi } from "vitest"
import LegalReview from "./LegalReview.svelte"

afterEach(() => document.body.replaceChildren())

describe("LegalReview", () => {
  it("gives the part with the summaries to the popover's scrolling", () => {
    const target = document.body.appendChild(document.createElement("div"))
    const scroller = vi.fn()
    const url = "https://dict.example"
    const app = mount(LegalReview, {
      target,
      props: {
        review: {
          url,
          serverName: "Dict",
          documents: ["privacy"],
          pending: {
            privacyLink: `${url}/privacy`,
            privacyHash: "a",
            tosLink: `${url}/tos`,
            tosHash: "b",
            privacyChange: "Kept for 30 days.",
          },
        },
        again: () => {},
        scroller,
      },
    })
    flushSync()
    const marked = target.querySelector("[data-popover-scroll]")
    expect(marked?.textContent).toContain("Kept for 30 days.")
    expect(marked?.querySelector("button")).toBeNull()
    expect(scroller).toHaveBeenCalledWith(marked)
    void unmount(app)
  })
})
