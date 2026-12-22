<script lang="ts">
  import { prefersReducedMotion } from "svelte/motion"
  import { inHand, lean, toss, tossWait } from "./hand"

  /** A hand of the cards to send, drawn like the finale's card. It fans out as it shows, and each one sent flies off. */
  let { count }: { count: number } = $props()

  const cards = $derived(inHand(count))

  /** When the last card tossed leaves. */
  let left = -Infinity

  const leave = (card: HTMLElement) => {
    if (prefersReducedMotion.current) {
      return { duration: 0 }
    }
    const now = performance.now()
    const wait = tossWait(now, left)
    left = now + wait
    return { duration: toss(card, wait) }
  }
</script>

<div class="hand" data-hand aria-hidden="true">
  {#each cards as card, index (card)}
    {@const degrees = lean(index, cards.length)}
    <div class="card" data-lean={degrees} style:--lean="{degrees}deg" out:leave>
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
    animation: fan 520ms backwards;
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
