<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import type { BoundRoute } from "$lib/dict/lookup"
  import { pairName } from "$lib/languages"
  import { WHEEL_LINE_PX } from "../page/hold"
  import { dip, glider } from "./motion"
  import StickHint from "./StickHint.svelte"

  /** `shown` is the key of the route in use. `pick` gets the key of the one picked. */
  let {
    languages,
    held = [],
    steps = true,
    shown,
    pick,
    byPad = false,
  }: {
    languages: Array<BoundRoute>
    /** Keys of the ones that get a word from this private place only when picked. */
    held?: Array<string>
    /** Whether the keys, or the stick, have another language to go to. */
    steps?: boolean
    shown: string | undefined
    pick: (key: string) => void
    /** Whether a gamepad opened the popover, so its left stick shows in place of the keys. */
    byPad?: boolean
  } = $props()

  let previous = $state<HTMLElement | null>(null)
  let next = $state<HTMLElement | null>(null)

  let stickLeft = $state<StickHint>()
  let stickRight = $state<StickHint>()

  /** Sinks the keycap of a real Z or C, or moves the stick that stands in for it. */
  export const press = (step: 1 | -1) => {
    dip(step === 1 ? next : previous)
    ;(step === 1 ? stickRight : stickLeft)?.push()
  }

  const glide = glider()

  /** Faded at an end with more languages past it, wide enough that a language there shows it is cut off. */
  const FADE_PX = 32

  let strip = $state<HTMLElement>()
  /** Whether there are more languages to scroll to on each side. */
  let more = $state({ start: false, end: false })

  const measure = () => {
    if (strip !== undefined) {
      more = {
        start: strip.scrollLeft > 0,
        end: strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1,
      }
    }
  }

  $effect(() => {
    if (strip === undefined) {
      return
    }
    const observer = new ResizeObserver(measure)
    observer.observe(strip)
    return () => observer.disconnect()
  })

  /** Scrolls as little as it can to bring `button` clear of the faded ends. */
  const scrollToShow = (bar: HTMLElement, button: HTMLElement, behavior: ScrollBehavior) => {
    const { left, right } = bar.getBoundingClientRect()
    const item = button.getBoundingClientRect()
    const by =
      item.left < left + FADE_PX
        ? item.left - (left + FADE_PX)
        : item.right > right - FADE_PX
          ? item.right - (right - FADE_PX)
          : 0
    if (by !== 0) {
      bar.scrollBy({ left: by, behavior })
    }
  }

  /** Set once the bar has scrolled to the language it opened on. */
  let placed = false

  // On open, the language in use can be scrolled out of view. A pick under a faded end slides clear of it.
  $effect(() => {
    const button = shown === undefined ? null : strip?.querySelector(`[data-code="${CSS.escape(shown)}"]`)
    if (strip !== undefined && button instanceof HTMLElement) {
      const still = !placed || matchMedia("(prefers-reduced-motion: reduce)").matches
      scrollToShow(strip, button, still ? "instant" : "smooth")
      placed = true
    }
  })

  /**
   * Lets a mouse wheel scroll the bar sideways, and a sideways swipe while Alt is held, which the page's hold leaves to
   * it. Svelte's `onwheel` is passive, so it could not keep the page still.
   */
  const wheelScrolls = (target: HTMLElement) => {
    const onWheel = (event: WheelEvent) => {
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      // Without Alt a sideways swipe scrolls the bar by itself, and more smoothly.
      if (target.scrollWidth <= target.clientWidth || (sideways && !event.altKey)) {
        return
      }
      // Alt + wheel goes through history in Firefox.
      event.preventDefault()
      // Firefox can count a mouse wheel in lines.
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? WHEEL_LINE_PX
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? target.clientWidth
            : 1
      target.scrollLeft += (sideways ? event.deltaX : event.deltaY) * unit
    }
    target.addEventListener("wheel", onWheel, { passive: false })
    return () => target.removeEventListener("wheel", onWheel)
  }

  /** A mouse drag farther than this scrolls the bar instead of picking the language it started on. */
  const DRAG_PX = 4

  /** Lets a mouse drag the bar sideways. A finger scrolls it by itself. */
  const dragScrolls = (target: HTMLElement) => {
    let drag: { pointer: number; x: number; left: number; moved: boolean } | undefined
    /** Set when the press that just ended dragged, so its click picks nothing. */
    let dragged = false
    const onDown = (event: PointerEvent) => {
      dragged = false
      if (event.pointerType === "mouse" && event.button === 0 && target.scrollWidth > target.clientWidth) {
        drag = { pointer: event.pointerId, x: event.clientX, left: target.scrollLeft, moved: false }
      }
    }
    const onMove = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId) {
        return
      }
      // A press that ended off the bar before the drag began went unseen.
      if ((event.buttons & 1) === 0) {
        drag = undefined
        return
      }
      const by = event.clientX - drag.x
      if (!drag.moved && Math.abs(by) < DRAG_PX) {
        return
      }
      if (!drag.moved) {
        drag.moved = true
        // So the drag goes on once the cursor leaves the bar.
        target.setPointerCapture(event.pointerId)
      }
      target.scrollLeft = drag.left - by
    }
    const onUp = (event: PointerEvent) => {
      if (drag?.pointer === event.pointerId) {
        dragged = drag.moved
        drag = undefined
      }
    }
    const onClick = (event: MouseEvent) => {
      if (dragged) {
        event.stopPropagation()
        event.preventDefault()
        dragged = false
      }
    }
    target.addEventListener("pointerdown", onDown)
    target.addEventListener("pointermove", onMove)
    target.addEventListener("pointerup", onUp)
    target.addEventListener("pointercancel", onUp)
    target.addEventListener("click", onClick, { capture: true })
    return () => {
      target.removeEventListener("pointerdown", onDown)
      target.removeEventListener("pointermove", onMove)
      target.removeEventListener("pointerup", onUp)
      target.removeEventListener("pointercancel", onUp)
      target.removeEventListener("click", onClick, { capture: true })
    }
  }
</script>

<div class="mt-auto flex shrink-0 items-center gap-2 border-t p-2 select-none">
  {#if !steps}
    <!-- Only a click picks one here. -->
  {:else if byPad}
    <StickHint bind:this={stickLeft} side={-1} title="Left stick: previous language" />
  {:else}
    <Keycap bind:ref={previous} class="touch:hidden shrink-0" title="Previous language">Z</Keycap>
  {/if}
  <div
    bind:this={strip}
    {@attach wheelScrolls}
    {@attach dragScrolls}
    data-popover-sideways
    class={[
      "relative isolate flex min-w-0 flex-1 justify-center-safe gap-1 overflow-x-auto [scrollbar-width:none]",
      more.start && more.end
        ? "mask-x-from-[calc(100%-2rem)] mask-x-to-100%"
        : more.start
          ? "mask-l-from-[calc(100%-2rem)] mask-l-to-100%"
          : more.end && "mask-r-from-[calc(100%-2rem)] mask-r-to-100%",
    ]}
    role="group"
    aria-label="Languages"
    onscroll={measure}
  >
    {#each languages as { key, lang, name, serverName } (key)}
      {@const active = shown === key}
      <button
        type="button"
        data-code={key}
        class={[
          "relative h-6 min-w-8 shrink-0 cursor-pointer rounded-md px-2.25 text-xs font-medium",
          // Drawn over the button like the highlight, as a border of its own is rounded and leaves the two unequal.
          active
            ? "text-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-foreground before:absolute before:inset-0 before:border-border before:rounded-md before:border",
          !active && held.includes(key) && "opacity-70 before:border-dashed",
        ]}
        aria-pressed={active}
        title={held.includes(key)
          ? `Send this word to ${serverName} for ${pairName(lang)}. It gets none from private places by itself.`
          : `Use ${pairName(lang)} from ${serverName} on this page. Change the order and names under Appearance in settings.`}
        onclick={() => pick(key)}
      >
        {#if active}
          <!-- Behind every button, so it glides under their names. -->
          <span
            {@attach glide}
            class="bg-muted border-foreground/25 absolute inset-y-0 left-0 -z-10 w-full rounded-md border"
            aria-hidden="true"
          ></span>
        {/if}
        {name}
      </button>
    {/each}
  </div>
  {#if !steps}
    <!-- Nor here. -->
  {:else if byPad}
    <StickHint bind:this={stickRight} side={1} title="Left stick: next language" />
  {:else}
    <Keycap bind:ref={next} class="touch:hidden shrink-0" title="Next language">C</Keycap>
  {/if}
</div>
