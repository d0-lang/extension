<script lang="ts">
  import AllSent from "../finale/AllSent.svelte"
  import type { Review } from "../review.svelte"
  import AiCard from "./AiCard.svelte"
  import Done from "./Done.svelte"
  import Fix from "./Fix.svelte"
  import Ready from "./Ready.svelte"
  import Skipped from "./Skipped.svelte"
  import type { AiSort } from "./sort.svelte"
  import Start from "./Start.svelte"

  let {
    review,
    sort,
    fields,
    audio,
    dark,
  }: {
    review: Review
    sort: AiSort
    /** The current card's fields, for the card view. */
    fields: Record<string, string> | undefined
    audio: boolean
    dark: boolean
  } = $props()
</script>

{#if sort.view === "start"}
  <Start {sort} />
{:else if sort.view === "fix"}
  <Fix {sort} />
{:else if sort.view === "skipped"}
  <Skipped {sort} />
{:else if sort.view === "ready"}
  <Ready {sort} />
{:else if sort.allSent}
  <AllSent count={sort.sent} flew={sort.sentTogether} />
{:else if sort.view === "done"}
  <Done {sort} />
{:else if sort.view === "cards" && review.current !== undefined && review.draft !== undefined && fields !== undefined}
  <AiCard {review} {sort} seed={review.current} draft={review.draft} {fields} {audio} {dark} />
{/if}
