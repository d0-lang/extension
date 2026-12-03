/** The button before YouTube's CC button that picks the translation, and the menu it opens. */
import type { CreatorTrack } from "$lib/captions"
import CheckIcon from "@lucide/svelte/icons/check"
import LanguagesIcon from "@lucide/svelte/icons/languages"
import { mount, unmount } from "svelte"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import css from "./button.css?inline"

const STYLE_ID = "dadict-translation-style"

/** Kept from the player, which would take them as play, pause, its own menu or a drag. */
const KEPT = [
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "click",
  "dblclick",
  "contextmenu",
  "touchstart",
  "touchend",
]

/** Room between the menu and the button it opens from, like the player's own menus have. */
const GAP_PX = 12

/** What the menu offers, which of it shows, and whether one could not be had. */
export type Choice = {
  offer: ReadonlyArray<CreatorTrack>
  picked: CreatorTrack | undefined
  failed: (track: CreatorTrack) => boolean
}

const addStyle = () => {
  if (document.getElementById(STYLE_ID) === null) {
    const style = document.createElement("style")
    style.id = STYLE_ID
    style.textContent = css
    document.head.append(style)
  }
}

const keepFromPlayer = (element: HTMLElement) => {
  for (const type of KEPT) {
    element.addEventListener(type, (event) => event.stopPropagation())
  }
}

/** Calls `onPick` with the track the viewer picks, or `undefined` for none. */
export const translationButton = (
  ctx: ContentScriptContext,
  onPick: (track: CreatorTrack | undefined) => void,
) => {
  let button: HTMLButtonElement | undefined
  let player: HTMLElement | undefined
  let choice: Choice | undefined
  let menu: HTMLElement | undefined
  let closing: AbortController | undefined
  /** The icons, which are components to unmount with what holds them. */
  let buttonIcon: ReturnType<typeof mount> | undefined
  let menuIcons: Array<ReturnType<typeof mount>> = []

  const close = () => {
    closing?.abort()
    closing = undefined
    for (const icon of menuIcons) {
      void unmount(icon)
    }
    menuIcons = []
    menu?.remove()
    menu = undefined
    button?.setAttribute("aria-expanded", "false")
  }

  const item = (label: string, note: string | undefined, checked: boolean, onClick: () => void) => {
    const element = document.createElement("button")
    element.type = "button"
    element.setAttribute("role", "menuitemradio")
    element.setAttribute("aria-checked", String(checked))
    menuIcons.push(mount(CheckIcon, { target: element, props: { size: 16, "aria-hidden": "true" } }))
    const text = document.createElement("span")
    const name = document.createElement("span")
    name.textContent = label
    text.append(name)
    if (note !== undefined) {
      const small = document.createElement("span")
      small.textContent = note
      text.append(small)
    }
    element.append(text)
    element.addEventListener("click", () => {
      close()
      onClick()
    })
    return element
  }

  const open = () => {
    close()
    if (button === undefined || player === undefined || choice === undefined) {
      return
    }
    const { offer, picked, failed } = choice
    const element = document.createElement("div")
    element.dataset.dadictMenu = ""
    element.dataset.dadictTranslationMenu = ""
    element.setAttribute("role", "menu")
    element.setAttribute("aria-label", "Translation")
    const heading = document.createElement("div")
    heading.dataset.heading = ""
    const title = document.createElement("span")
    title.textContent = "Translation"
    const hint = document.createElement("span")
    hint.textContent = "Shown at the other edge of the video"
    heading.append(title, hint)
    element.append(heading, document.createElement("hr"))
    element.append(item("Off", undefined, picked === undefined, () => onPick(undefined)))
    for (const track of offer) {
      const note = failed(track) ? "Could not load it. Pick it to try again." : undefined
      element.append(item(track.label, note, track === picked, () => onPick(track)))
    }
    keepFromPlayer(element)
    player.append(element)
    menu = element
    button.setAttribute("aria-expanded", "true")

    const box = player.getBoundingClientRect()
    const from = button.getBoundingClientRect()
    element.style.right = `${Math.max(GAP_PX, box.right - from.right)}px`
    element.style.bottom = `${box.bottom - from.top + GAP_PX}px`
    element.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()

    closing = new AbortController()
    const signal = AbortSignal.any([closing.signal, ctx.signal])
    window.addEventListener(
      "pointerdown",
      (event) => {
        const path = event.composedPath()
        if (!path.includes(element) && (button === undefined || !path.includes(button))) {
          close()
        }
      },
      { capture: true, signal },
    )
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") {
          event.stopPropagation()
          close()
          button?.focus()
        }
      },
      { capture: true, signal },
    )
    window.addEventListener("blur", close, { signal })
  }

  const create = (): HTMLButtonElement => {
    addStyle()
    const element = document.createElement("button")
    element.type = "button"
    element.className = "ytp-button"
    element.dataset.dadictTranslate = ""
    element.setAttribute("aria-label", "Translation")
    element.setAttribute("aria-haspopup", "menu")
    element.setAttribute("aria-expanded", "false")
    element.title = "Translation"
    buttonIcon = mount(LanguagesIcon, { target: element, props: { size: 24, "aria-hidden": "true" } })
    keepFromPlayer(element)
    element.addEventListener("click", () => (menu === undefined ? open() : close()))
    return element
  }

  const remove = () => {
    close()
    if (buttonIcon !== undefined) {
      void unmount(buttonIcon)
      buttonIcon = undefined
    }
    button?.remove()
    button = undefined
  }
  ctx.onInvalidated(remove)

  /** Sets `name` on `element` only when it changes, as this runs on every frame. */
  const setAttribute = (element: HTMLElement, name: string, value: string) => {
    if (element.getAttribute(name) !== value) {
      element.setAttribute(name, value)
    }
  }

  return {
    /**
     * Puts the button in `next`'s controls offering `nextChoice`, hidden while there is nothing to offer. Players
     * without the CC button, like the one for Shorts, get none.
     */
    update: (next: HTMLElement, nextChoice: Choice | undefined) => {
      const captionsButton = next.querySelector(".ytp-subtitles-button")
      if (captionsButton === null) {
        remove()
        return
      }
      if (player !== next) {
        close()
        player = next
      }
      button ??= create()
      if (button.nextElementSibling !== captionsButton) {
        captionsButton.before(button)
      }
      choice = nextChoice
      const hidden = choice === undefined || choice.offer.length === 0
      if (button.hidden !== hidden) {
        button.hidden = hidden
      }
      setAttribute(button, "aria-pressed", String(choice?.picked !== undefined))
      if (hidden) {
        close()
      }
    },
    remove,
  }
}
