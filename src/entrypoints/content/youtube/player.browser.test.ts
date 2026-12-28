import { afterEach, describe, expect, it } from "vitest"
import { YOUTUBE_HOST } from "./player"

const createPlayer = () => {
  const player = document.createElement("div")
  player.style.cssText = "position: relative; width: 640px; height: 360px"
  player.innerHTML = `
    <div class="ytp-chrome-top" style="position: absolute; top: 0; height: 40px; width: 100%"></div>
    <div class="ytp-chrome-bottom" style="position: absolute; bottom: 0; height: 59px; width: 100%"></div>`
  document.body.append(player)
  const [title, controls] = player.querySelectorAll<HTMLElement>("div")
  return { player, title: title!, controls: controls! }
}

afterEach(() => {
  document.head.querySelector("style[data-test]")?.remove()
  document.body.replaceChildren()
})

describe("YouTube's bars", () => {
  it("stay kept clear while YouTube hides them for a held 2x", () => {
    const { player, title, controls } = createPlayer()
    expect(YOUTUBE_HOST.bars(player)).toEqual({ top: 40, bottom: 59 })

    title.style.display = "none"
    controls.style.display = "none"
    expect(YOUTUBE_HOST.bars(player)).toEqual({ top: 40, bottom: 59 })

    title.style.display = ""
    controls.style.display = ""
    controls.style.height = "80px"
    expect(YOUTUBE_HOST.bars(player)).toEqual({ top: 40, bottom: 80 })
  })

  it("take no room in a player that has none", () => {
    const { player } = createPlayer()
    const style = document.createElement("style")
    style.dataset.test = ""
    style.textContent = ".ytp-hide-controls > div { display: none }"
    document.head.append(style)
    expect(YOUTUBE_HOST.bars(player)).toEqual({ top: 40, bottom: 59 })

    player.classList.add("ytp-hide-controls")
    expect(YOUTUBE_HOST.bars(player)).toEqual({ top: 0, bottom: 0 })
  })
})
