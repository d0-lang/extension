<script lang="ts">
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left"
  import InfoIcon from "@lucide/svelte/icons/info"
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
  import { prefersReducedMotion } from "svelte/motion"
  import Keycap from "$lib/components/Keycap.svelte"
  import { Button } from "$lib/components/ui/button"
  import type { CardDraft, CardSeed } from "$lib/storage"
  import CardPreview from "../CardPreview.svelte"
  import { hasMeaning } from "../fields"
  import { arriveInPlace, leaveCard } from "../motion"
  import type { Review } from "../review.svelte"
  import { cardNotes } from "./notes"
  import type { AiSort } from "./sort.svelte"

  let {
    review,
    sort,
    seed,
    draft,
    fields,
    audio,
    dark,
  }: {
    review: Review
    sort: AiSort
    seed: CardSeed
    draft: CardDraft
    fields: Record<string, string>
    audio: boolean
    dark: boolean
  } = $props()

  const total = $derived(review.queue?.length ?? review.shown.length)
  const sendOf = $derived(sort.sendingAll?.of ?? sort.sendable.length)
  const position = $derived(total - review.shown.length + review.shown.indexOf(seed) + 1)
  const notes = $derived(cardNotes(seed, draft, sort.aiSeeds, review.inAnki))

  const leaving = (card: Element | null) => {
    const left = review.left
    if (prefersReducedMotion.current || !(card instanceof HTMLElement) || left?.id !== card.dataset.seed) {
      return undefined
    }
    return left?.how
  }

  const leave = (card: HTMLElement) => leaveCard(card, leaving(card))

  const arrive = (card: HTMLElement) => arriveInPlace(card, leaving(card.previousElementSibling))
</script>

<!-- Room under the card for the bar the buttons sit in. -->
<div class="mx-auto flex w-full max-w-xl flex-col gap-4 pb-32">
  <div class="flex items-center gap-3">
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Back to kept words"
      title="Back to kept words"
      onclick={sort.close}
    >
      <ArrowLeftIcon />
    </Button>
    <span class="text-muted-foreground text-sm tabular-nums">{position} of {total}</span>
    <span class="bg-muted h-1 flex-1 overflow-hidden rounded-full" aria-hidden="true">
      <span
        class="bg-link block h-full transition-[width] motion-reduce:transition-none"
        style:width="{((position - 1) / total) * 100}%"
      ></span>
    </span>
    <Button
      size="sm"
      class="bg-link/10 text-link hover:bg-link/20"
      disabled={sort.sendable.length === 0 || sort.sendingAll !== undefined || review.sending}
      onclick={() => void sort.sendAll()}
    >
      <!-- The longest label holds the width, so the bar beside it stays put while the cards go. -->
      <span class="grid justify-items-center tabular-nums *:col-start-1 *:row-start-1">
        <span class="invisible" aria-hidden="true">Sending {sendOf} of {sendOf}…</span>
        <span
          >{sort.sendingAll === undefined
            ? `Send all ${sort.sendable.length}`
            : `Sending ${sort.sendingAll.done + 1} of ${sort.sendingAll.of}…`}</span
        >
      </span>
    </Button>
  </div>

  <!-- The card leaving and the one coming in share the cell, with each card's notes going and coming with it. -->
  <div class="grid grid-cols-[minmax(0,1fr)] items-start">
    {#key seed.id}
      <div class="col-start-1 row-start-1 flex flex-col gap-4" data-seed={seed.id} in:arrive out:leave>
        <CardPreview {fields} {audio} {dark} />
        {#if notes.length > 0}
          <div class="flex flex-col gap-1.5">
            {#each notes as note (note.text)}
              <p
                class={[
                  "flex items-start gap-2 text-sm",
                  note.warn ? "text-warning" : "text-muted-foreground",
                ]}
              >
                {#if note.warn}
                  <TriangleAlertIcon class="mt-0.5 size-4 shrink-0" />
                {:else}
                  <InfoIcon class="mt-0.5 size-4 shrink-0" />
                {/if}
                <span>{note.text}</span>
              </p>
            {/each}
          </div>
        {/if}
      </div>
    {/key}
  </div>
</div>

<!-- Pinned to the bottom, as in Anki, so a taller or shorter card never moves the buttons. -->
<div class="bg-background/95 fixed inset-x-0 bottom-0 z-10 border-t backdrop-blur">
  <div class="mx-auto flex max-w-xl flex-col gap-2 px-4 py-3">
    {#if review.error !== undefined || sort.error !== undefined}
      <p class="text-destructive text-sm" role="alert">{review.error ?? sort.error}</p>
    {:else if !hasMeaning(seed, draft)}
      <p class="text-muted-foreground text-sm">No meaning picked. Edit to pick one.</p>
    {/if}
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2">
      <Button variant="outline" size="lg" class="h-11" onclick={() => (sort.editing = true)}>
        Edit <Keycap class="touch:hidden">E</Keycap>
      </Button>
      <Button
        size="lg"
        class="h-11"
        disabled={!hasMeaning(seed, draft) || review.sending}
        onclick={() => void review.send()}
      >
        {review.sending ? "Sending…" : "Send to Anki"}
        <Keycap class="border-primary-foreground/40 text-primary-foreground touch:hidden">Enter</Keycap>
      </Button>
    </div>
  </div>
</div>
