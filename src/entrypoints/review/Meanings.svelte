<script lang="ts">
  import XIcon from "@lucide/svelte/icons/x"
  import { Checkbox } from "$lib/components/ui/checkbox"
  import type { LookupEntry } from "$lib/dict/types"
  import { posName } from "$lib/popover/labels"
  import Stressed from "$lib/popover/Stressed.svelte"
  import type { CardDraft, CardSeed } from "$lib/storage"
  import EditField from "./EditField.svelte"
  import { senseText } from "./fields"
  import type { Review } from "./review.svelte"

  let {
    review,
    seed,
    draft,
    entry,
  }: { review: Review; seed: CardSeed; draft: CardDraft; entry: LookupEntry } = $props()

  /** Other entries with meanings on the card, as for a pun. */
  const also = $derived(
    Object.entries(draft.also ?? {}).flatMap(([key, senses]) => {
      const other = seed.entries[Number(key)]
      return other === undefined || senses.length === 0 ? [] : [{ index: Number(key), entry: other, senses }]
    }),
  )
</script>

<ol class="flex flex-col gap-0.5" aria-label="Meanings of {entry.lemma}">
  {#each entry.senses as _, index (index)}
    <li
      class={[
        "flex items-start gap-3 rounded-md px-2 py-1.5",
        review.selected(index) ? "bg-accent" : "hover:bg-accent/50",
      ]}
    >
      <span class="text-muted-foreground w-4 shrink-0 pt-px text-right text-sm tabular-nums">
        {index + 1}
      </span>
      <Checkbox
        class="mt-0.5"
        aria-label="Pick meaning {index + 1}"
        checked={draft.senses.includes(index)}
        onCheckedChange={() => review.toggleSense(index)}
      />
      {#if review.editing === index}
        <EditField
          value={senseText(seed, draft, index)}
          label="Meaning {index + 1}"
          class="-my-1 text-sm leading-snug"
          keep={(text) => review.keepEdit(index, text)}
          cancel={review.cancelEdit}
          send={(text) => review.keepAndSend(index, text)}
        />
      {:else}
        <button
          type="button"
          class="flex-1 cursor-text text-start text-sm leading-snug"
          title="Edit this meaning (E)"
          dir="auto"
          onclick={() => review.edit(index)}
        >
          {senseText(seed, draft, index)}
        </button>
      {/if}
    </li>
  {/each}
</ol>

{#if draft.own !== undefined}
  <div class="flex flex-col gap-1">
    <h3 class="text-muted-foreground px-2 text-xs font-medium">
      Written by the AI{draft.word === undefined ? "" : ` for ${draft.word}`}
    </h3>
    <div
      class={[
        "flex items-start gap-3 rounded-md px-2 py-1.5",
        review.selected("own") ? "bg-accent" : "hover:bg-accent/50",
      ]}
    >
      <span class="w-4 shrink-0"></span>
      <Checkbox
        class="mt-0.5"
        aria-label="Use the meaning the AI wrote"
        checked={draft.own.picked}
        onCheckedChange={review.toggleOwn}
      />
      {#if review.editing === "own"}
        <EditField
          value={draft.own.text}
          label="The meaning the AI wrote"
          class="-my-1 text-sm leading-snug"
          keep={(text) => review.keepEdit("own", text)}
          cancel={review.cancelEdit}
          send={(text) => review.keepAndSend("own", text)}
        />
      {:else}
        <button
          type="button"
          class="flex-1 cursor-text text-start text-sm leading-snug"
          title="Edit this meaning (E)"
          dir="auto"
          onclick={() => review.edit("own")}
        >
          {draft.own.text}
        </button>
      {/if}
    </div>
  </div>
{/if}

{#if also.length > 0}
  <div class="flex flex-col gap-1">
    <h3 class="text-muted-foreground px-2 text-xs font-medium">Also on this card</h3>
    {#each also as other (other.index)}
      <div class="flex items-start gap-3 px-2 py-1 text-sm">
        <span class="flex-1 leading-snug" dir="auto">
          <span class="font-medium"><Stressed text={other.entry.lemma} /></span>
          <span class="text-muted-foreground text-xs">{posName(other.entry.pos)}</span>
          {other.senses.map((sense) => other.entry.senses[sense]?.glosses.join("; ")).join(" · ")}
        </span>
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground cursor-pointer"
          aria-label="Take {other.entry.lemma} off this card"
          onclick={() => review.dropAlso(other.index)}
        >
          <XIcon class="size-4" />
        </button>
      </div>
    {/each}
  </div>
{/if}
