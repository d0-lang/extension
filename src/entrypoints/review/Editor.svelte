<script lang="ts">
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
  import { onDestroy, untrack } from "svelte"
  import { prefersReducedMotion } from "svelte/motion"
  import Deck from "$lib/components/Deck.svelte"
  import { playDeck } from "$lib/components/deck"
  import { Button } from "$lib/components/ui/button"
  import Keycap from "$lib/components/Keycap.svelte"
  import { posName } from "$lib/popover/labels"
  import Stressed from "$lib/popover/Stressed.svelte"
  import type { CardDraft, CardSeed } from "$lib/storage"
  import Meanings from "./Meanings.svelte"
  import { arriveCard, leaveCard } from "./motion"
  import type { Focus, Leave, Review } from "./review.svelte"
  import Sentence from "./Sentence.svelte"

  let {
    review,
    seed,
    draft,
    sentence,
    launch,
  }: {
    review: Review
    seed: CardSeed
    draft: CardDraft
    /** The card's sentence as HTML, which `fields.ts` escaped. Empty for a word reached through a link. */
    sentence: string
    /** Gets where the Send button's card is, as the last word is sent, for the finale to fly it from. */
    launch?: (from: DOMRect) => void
  } = $props()

  const entry = $derived(seed.entries[draft.entry])

  let sendIcon = $state<HTMLElement>()
  /** The words left once the card being tossed is gone, while it is. The deck shows that many from the start. */
  let tossing = $state<number>()
  let tossEnd: ReturnType<typeof setTimeout> | undefined
  onDestroy(() => clearTimeout(tossEnd))

  /** As a send starts, not when Anki answers, which comes while the page already shows the next word. */
  const started = () => {
    const words = review.seeds.length
    const icon = sendIcon?.querySelector(".dict-deck")
    // The last card leaves for the finale instead.
    if (words <= 1) {
      if (icon !== undefined && icon !== null) {
        launch?.(icon.getBoundingClientRect())
      }
      return
    }
    tossing = words - 1
    playDeck(sendIcon, "send")
    clearTimeout(tossEnd)
    tossEnd = setTimeout(() => (tossing = undefined), 800)
  }

  /** The sends already shown, so only a new one plays. */
  let shownSends = untrack(() => review.sends)
  $effect(() => {
    const sends = review.sends
    if (sends > shownSends) {
      untrack(started)
    }
    shownSends = sends
  })

  /** How the card shown goes, if its word was just sent or dropped. Moving to another word swaps it at once. */
  const leaving = (card: Element | null): Leave | undefined => {
    const left = review.left
    if (prefersReducedMotion.current || !(card instanceof HTMLElement) || left?.id !== card.dataset.seed) {
      return undefined
    }
    return left?.how
  }

  const leave = (card: HTMLElement) => leaveCard(card, leaving(card))

  const arrive = (card: HTMLElement) => {
    const before = card.previousElementSibling
    return before instanceof HTMLElement ? arriveCard(card, before, leaving(before)) : { duration: 0 }
  }

  /** The ring a selected button gets, as the keys move onto it. */
  const buttonRing = (target: Focus) => (review.focus === target ? "ring-ring/60 ring-3" : undefined)
</script>

<div class="flex flex-col gap-4">
  <!-- The card leaving and the one coming in share the cell, so they never stack. -->
  <div class="grid grid-cols-[minmax(0,1fr)] items-start">
    {#key seed.id}
      <div class="col-start-1 row-start-1 flex flex-col gap-4" data-seed={seed.id} in:arrive out:leave>
        <Sentence {review} {seed} {draft} html={sentence} />

        {#if seed.entries.length > 1}
          <div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Entry">
            {#each seed.entries as option, index (index)}
              <button
                type="button"
                role="radio"
                aria-checked={index === draft.entry}
                class={[
                  "cursor-pointer rounded-md border px-2.5 py-1 text-sm",
                  index === draft.entry ? "border-link bg-link/10" : "hover:bg-accent",
                ]}
                onclick={() => review.pickEntry(index)}
              >
                <span class="font-medium"><Stressed text={option.lemma} /></span>
                <span class="text-muted-foreground text-xs">{posName(option.pos)}</span>
              </button>
            {/each}
          </div>
        {/if}

        {#if entry !== undefined && review.inAnki[entry.lemma] === true}
          <p
            class="bg-destructive/10 text-destructive flex items-center gap-2 rounded-md px-3 py-2 text-sm"
            role="status"
          >
            <TriangleAlertIcon class="size-4 shrink-0" />
            <span>Anki already has a card for <Stressed text={entry.lemma} />.</span>
          </p>
        {/if}

        {#if entry !== undefined}
          <Meanings {review} {seed} {draft} {entry} />
        {/if}
      </div>
    {/key}
  </div>

  <div class="flex flex-wrap items-center gap-2">
    <Button
      class={[
        "[--deck-fill:var(--primary)] hover:[--deck-fill:color-mix(in_oklch,var(--primary)_80%,var(--background))]",
        // The next word may have no meanings picked, which disables the button under the card still in the air.
        tossing !== undefined && "disabled:opacity-100",
        buttonRing("send"),
      ]}
      disabled={draft.senses.length === 0 || review.sending}
      onclick={() => {
        review.focus = "send"
        void review.send()
      }}
    >
      <span bind:this={sendIcon} class="inline-flex"
        ><Deck class="size-4" single={(tossing ?? review.seeds.length) === 1} /></span
      >
      {review.sending ? "Sending…" : "Send to Anki"}
      <Keycap>Ctrl</Keycap><Keycap>Enter</Keycap>
    </Button>
    <Button
      class={buttonRing("drop")}
      variant={review.dropArmed ? "destructive" : "outline"}
      onclick={() => {
        review.focus = "drop"
        void review.drop()
      }}
    >
      {review.dropArmed ? "Drop it for good?" : "Drop"}
      <Keycap>X</Keycap>
    </Button>
    {#if review.dropArmed}
      <p class="text-muted-foreground text-sm">
        Press <Keycap>X</Keycap> again, or <Keycap>Esc</Keycap> to keep it.
      </p>
    {:else if draft.senses.length === 0}
      <p class="text-muted-foreground text-sm">Pick at least one meaning.</p>
    {/if}
  </div>
  {#if review.error !== undefined}
    <p class="text-destructive text-sm" role="alert">{review.error}</p>
  {/if}
</div>
