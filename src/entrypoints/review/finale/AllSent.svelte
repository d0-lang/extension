<script lang="ts">
  import { onMount, untrack } from "svelte"
  import { prefersReducedMotion } from "svelte/motion"
  import Keycap from "$lib/components/Keycap.svelte"
  import { PAGE_LEAVE_MS } from "../motion"
  import { jump, MIDDLE } from "./jump"

  /**
   * Played once, when this page sent the last kept word: its card jumps off to Anki, and a ring and a tick draw.
   * `flew` leaves the jump out, for cards already seen flying off.
   */
  let { count, flew = false }: { count: number; flew?: boolean } = $props()

  let stage = $state<HTMLElement>()
  /** Whether the card has left, so the circle and the text come in. */
  let flown = $state(untrack(() => flew) || prefersReducedMotion.current)

  onMount(() => {
    if (flown || stage === undefined) {
      return
    }
    const controller = new AbortController()
    // The review page clears first.
    const wait = setTimeout(() => {
      // The text shows even if the jump fails, and whatever of it still runs stops.
      void jump(stage!, controller.signal)
        .catch(() => {
          controller.abort()
          return true
        })
        .then((done) => (flown = done))
    }, PAGE_LEAVE_MS)
    return () => {
      clearTimeout(wait)
      controller.abort()
    }
  })
</script>

<!--
  Out over the page's padding, so the lines run up to the header and to the sides. At least tall enough that the card
  stays in view until it shoots off the top.
-->
<div
  bind:this={stage}
  class:quick={flew}
  class="relative -mx-4 -my-6 h-[calc(100svh-3.5rem-1px)] min-h-[34rem] overflow-hidden md:-mx-6"
  style:--middle="{MIDDLE * 100}%"
>
  {#if flown}
    <svg viewBox="0 0 24 24" class="badge" aria-hidden="true">
      <circle class="ring" cx="12" cy="12" r="10" pathLength="1" transform="rotate(-90 12 12)" />
      <path class="tick" d="M7.5 12.4l3 3.1 6-6.4" pathLength="1" />
    </svg>
    <div class="words mx-auto flex max-w-md flex-col gap-1.5 px-4 text-center">
      <h1 class="text-xl font-semibold">All sent</h1>
      <p class="text-muted-foreground text-sm">
        {count === 1 ? "The card went" : `${count} cards went`} to Anki. Press <Keycap>Q</Keycap> in the popover
        to keep more.
      </p>
    </div>
  {/if}
</div>

<style>
  /* In the middle, where the card stood. */
  .badge {
    position: absolute;
    left: calc(50% - 36px);
    top: calc(var(--middle) - 36px);
    width: 72px;
    height: 72px;
    animation: pop 500ms 140ms ease-out backwards;
  }

  .ring,
  .tick {
    fill: none;
    stroke: var(--link);
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    animation: draw 450ms 140ms cubic-bezier(0.5, 0, 0.3, 1) forwards;
  }

  .tick {
    animation-duration: 300ms;
    animation-delay: 470ms;
  }

  /* With no jump before it there is less to wait for. */
  @media (prefers-reduced-motion: no-preference) {
    .quick .tick {
      animation-delay: 300ms;
    }

    .quick .words {
      animation-duration: 260ms;
      animation-delay: 200ms;
    }
  }

  /* Just under the circle. */
  .words {
    position: absolute;
    inset-inline: 0;
    top: calc(var(--middle) + 54px);
    animation: rise 400ms 480ms ease-out backwards;
  }

  @keyframes pop {
    0% {
      transform: scale(0.6);
      opacity: 0;
    }
    60% {
      transform: scale(1.08);
      opacity: 1;
    }
  }

  @keyframes draw {
    to {
      stroke-dashoffset: 0;
    }
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }

  /* Straight to the end: the ring and tick drawn, the text in place. */
  @media (prefers-reduced-motion: reduce) {
    .badge,
    .ring,
    .tick,
    .words {
      animation-duration: 1ms;
      animation-delay: 0ms;
    }
  }
</style>
