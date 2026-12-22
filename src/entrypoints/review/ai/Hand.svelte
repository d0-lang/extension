<script lang="ts">
  import { prefersReducedMotion } from "svelte/motion"
  import { flight, lean, toss, tossLeft, tossWait } from "./hand"

  /** A hand of `shown` cards, drawn like the finale's card. It fans out as it shows, and the ones it loses fly off. */
  let { shown }: { shown: number } = $props()

  /** When the last card tossed leaves. */
  let last = -Infinity

  let hand = $state<HTMLElement>()
  const tossed = new Set<Element>()

  const next = (card: Element, degrees: number) => {
    const now = performance.now()
    const wait = tossWait(now, last)
    last = now + wait
    tossed.add(card)
    return toss(degrees, wait)
  }

  const leave = (card: HTMLElement, degrees: number) =>
    prefersReducedMotion.current ? { duration: 0 } : next(card, degrees)

  /**
   * Sends off the cards still held, for a screen that goes as the last one is sent. Returns how long until all are
   * gone. Svelte no longer updates a screen that goes, so the cards cannot leave by themselves.
   */
  export const empty = (): number => {
    const held = [...(hand?.children ?? [])].filter((card) => !tossed.has(card)).reverse()
    for (const card of held) {
      const degrees = Number(card.getAttribute("data-lean"))
      const { delay, duration } = next(card, degrees)
      card.animate([flight(degrees, 0), flight(degrees, 1)], {
        delay,
        duration,
        easing: "ease-in",
        fill: "forwards",
      })
    }
    return tossLeft(performance.now(), last)
  }
</script>

<div bind:this={hand} class="hand" data-hand aria-hidden="true">
  {#each { length: shown }, index (index)}
    {@const degrees = lean(index, shown)}
    <div class="card" data-lean={degrees} style:--lean="{degrees}deg" out:leave={degrees}>
      <i></i><i></i><i></i><i></i>
    </div>
  {/each}
</div>

<style>
  .hand {
    position: relative;
    width: 150px;
    height: 108px;
    margin-inline: auto;
    animation: rise 200ms ease-out;
  }

  .card {
    position: absolute;
    left: 47px;
    top: 12px;
    display: grid;
    width: 56px;
    height: 80px;
    align-content: start;
    gap: 6px;
    padding: 11px 8px;
    border: 2px solid var(--foreground);
    border-radius: 7px;
    background: var(--background);
    /* Below the cards, where a hand would hold them. */
    transform-origin: 50% 150%;
    transform: rotate(var(--lean));
    transition: transform 240ms cubic-bezier(0.3, 1.3, 0.5, 1);
    animation: fan 360ms backwards;
  }

  /* The word, and the sentence under it. */
  .card i {
    height: 4px;
    border-radius: 2px;
    background: var(--muted-foreground);
    opacity: 0.45;
  }

  .card i:first-child {
    width: 60%;
    background: var(--link);
    opacity: 0.9;
  }

  .card i:nth-child(3) {
    width: 75%;
  }

  @keyframes rise {
    from {
      transform: translateY(16px);
      opacity: 0;
    }
  }

  @keyframes fan {
    0%,
    25% {
      transform: rotate(0);
      animation-timing-function: cubic-bezier(0.3, 0.7, 0.4, 1);
    }
    70% {
      transform: rotate(calc(var(--lean) * 1.14));
      animation-timing-function: ease-in-out;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hand,
    .card {
      animation: none;
      transition: none;
    }
  }
</style>
