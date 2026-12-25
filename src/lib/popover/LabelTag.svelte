<script lang="ts">
  import type { LabelExplanation } from "$lib/storage"
  import { DISMISS_TAG } from "./keyboard"
  import StickHint from "./StickHint.svelte"

  let {
    label,
    explanation,
    byPad = false,
  }: {
    label: string
    explanation: LabelExplanation | undefined
    /** Whether a gamepad opened the popover. Its viewer then hears of the right stick when they take the mouse. */
    byPad?: boolean
  } = $props()

  /** Space kept between the tooltip and the popover's sides or the viewport's edge, and between it and the tag. */
  const MARGIN_PX = 8
  const GAP_PX = 4

  const tipId = $props.id()
  let tag = $state<HTMLButtonElement>()
  let tip = $state<HTMLElement>()
  /** Set by a move over the tag, not on entering it, since the popover can open with the tag under a still cursor. */
  let hovered = $state(false)
  let focused = $state(false)
  /** Set by a click, so the tooltip stays and takes the pointer, for selecting its text. */
  let pinned = $state(false)
  /** Set by what closes it under the pointer, so the pointer still over the tag doesn't open it again until it leaves. */
  let dismissed = false
  let place = $state<{ top: number; left: number }>()
  const open = $derived(hovered || focused || pinned)
  const hinted = $derived(byPad && (hovered || pinned))

  // However it was opened, a gamepad closes it. See `DISMISS_TAG`.
  $effect(() => {
    const target = tag
    const dismiss = () => {
      dismissed = hovered
      hovered = false
      pinned = false
      target?.blur()
    }
    target?.addEventListener(DISMISS_TAG, dismiss)
    return () => target?.removeEventListener(DISMISS_TAG, dismiss)
  })

  // A press anywhere but the tag or the tooltip lets a pinned tooltip go. The tag's own click toggles it.
  $effect(() => {
    if (!pinned) {
      return
    }
    const unpin = (event: PointerEvent) => {
      const path = event.composedPath()
      if ((tag === undefined || !path.includes(tag)) && (tip === undefined || !path.includes(tip))) {
        pinned = false
      }
    }
    window.addEventListener("pointerdown", unpin, { capture: true })
    return () => window.removeEventListener("pointerdown", unpin, { capture: true })
  })

  // In the browser's top layer, as the scroller's fade would cut it off. It sits below the tag, or above it near the
  // bottom of the viewport, and stays within the popover's sides.
  $effect(() => {
    if (!open || tag === undefined || tip === undefined) {
      place = undefined
      return
    }
    // The hint makes it taller, so it may fit elsewhere.
    void hinted
    const shown = tip
    shown.showPopover()
    const anchor = tag.getBoundingClientRect()
    // Unplaced, it sits in the viewport's corner.
    const { width, height } = tip.getBoundingClientRect()
    const bounds = tag.closest(".dict-popover")?.getBoundingClientRect() ?? {
      left: 0,
      right: window.innerWidth,
    }
    const below = anchor.bottom + GAP_PX
    place = {
      top:
        below + height + MARGIN_PX > window.innerHeight
          ? Math.max(MARGIN_PX, anchor.top - GAP_PX - height)
          : below,
      left: Math.max(bounds.left + MARGIN_PX, Math.min(anchor.left, bounds.right - width - MARGIN_PX)),
    }
    // A scroll moves the tag away from where the tooltip was placed.
    const close = () => {
      hovered = false
      pinned = false
      tag?.blur()
    }
    window.addEventListener("scroll", close, { capture: true, passive: true })
    return () => {
      window.removeEventListener("scroll", close, { capture: true })
      shown.hidePopover()
    }
  })
</script>

{#if explanation === undefined}
  <span class="bg-muted text-muted-foreground rounded px-1 text-xs whitespace-nowrap" data-label>{label}</span
  >
{:else}
  <button
    bind:this={tag}
    type="button"
    aria-describedby={tipId}
    class="bg-muted align-baseline leading-[normal] text-muted-foreground hover:text-foreground focus-visible:text-foreground cursor-help rounded px-1 text-xs whitespace-nowrap underline decoration-dotted underline-offset-2"
    data-label
    data-open={open ? "" : undefined}
    onclick={(event) => {
      pinned = !pinned
      // A second click closes it. Focus from a click would keep it open, but focus from the keyboard stays.
      if (!pinned && event.detail > 0) {
        tag?.blur()
        hovered = false
        dismissed = true
      }
    }}
    onpointermove={() => (hovered = !dismissed)}
    onpointerleave={() => {
      hovered = false
      dismissed = false
    }}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}>{label}</button
  ><!-- Always in the document, so a screen reader can read it as the tag's description. --><span
    bind:this={tip}
    id={tipId}
    role="tooltip"
    popover="manual"
    class={[
      "bg-popover text-popover-foreground fixed m-0 flex w-max max-w-64 cursor-text flex-col gap-0.5 rounded-md border px-2 py-1.5 text-xs whitespace-normal shadow-md select-text",
      !pinned && "pointer-events-none",
      (!open || place === undefined) && "invisible",
    ]}
    style:top="{place?.top ?? 0}px"
    style:left="{place?.left ?? 0}px"
    ><span class="font-medium wrap-anywhere">{explanation.name}</span
    >{#if explanation.text !== undefined}<span class="text-muted-foreground whitespace-pre-line wrap-anywhere"
        >{explanation.text}</span
      >{/if}{#if hinted}<span
        class="text-muted-foreground mt-1 flex items-center gap-1 border-t pt-1.5"
        data-pad-hint
        ><StickHint stick="R" side={-1} /><StickHint stick="R" side={1} />Right stick opens these too</span
      >{/if}</span
  >
{/if}
