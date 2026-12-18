<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { Button } from "$lib/components/ui/button"
  import { Checkbox } from "$lib/components/ui/checkbox"
  import { unstressed } from "$lib/popover/stress"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  const count = $derived(sort.skipped.length)
  const cards = $derived(sort.aiSeeds.length)
</script>

<div class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center">
  <div class="flex flex-col gap-2">
    <h1 class="text-3xl font-semibold tracking-tight">
      The AI skipped {count}
      {count === 1 ? "word" : "words"}
    </h1>
    <p class="text-muted-foreground">Remove them from the kept list, or keep one to sort it yourself.</p>
  </div>
  <ul class="divide-y rounded-lg border text-start">
    {#each sort.skipped as skipped, index (skipped.seed.id)}
      {@const id = `keep-${skipped.seed.id}`}
      <li class="flex items-center gap-3 px-4 py-2.5">
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="text-base font-medium">
            {unstressed(skipped.seed.entries[skipped.seed.entry]?.lemma ?? skipped.seed.word)}
          </span>
          {#if skipped.note !== ""}
            <span class="text-muted-foreground text-sm">{skipped.note}</span>
          {/if}
        </div>
        <label for={id} class="text-muted-foreground flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox {id} bind:checked={skipped.keep} />
          Keep
          {#if index < 9}
            <Keycap>{index + 1}</Keycap>
          {/if}
        </label>
      </li>
    {/each}
  </ul>
  <div class="grid gap-2">
    <Button size="lg" class="h-11 text-base" onclick={() => void sort.removeSkipped()}>
      {#if sort.removing > 0}
        Remove {sort.removing}{cards > 0 ? `, then the ${cards === 1 ? "card" : "cards"}` : ""}
      {:else}
        {cards > 0 ? `On to the ${cards === 1 ? "card" : "cards"}` : "Back to kept words"}
      {/if}
      <Keycap class="border-primary-foreground/40 text-primary-foreground ms-1">Enter</Keycap>
    </Button>
  </div>
  {#if sort.error !== undefined}
    <p class="text-warning text-sm" role="alert">{sort.error}</p>
  {/if}
  <div class="text-muted-foreground flex justify-center gap-1.5 text-sm">
    <button type="button" class="cursor-pointer underline underline-offset-3" onclick={sort.close}>
      Back to kept words
    </button>
    <Keycap>Esc</Keycap>
  </div>
</div>
