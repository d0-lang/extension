<script lang="ts">
  import { Button } from "$lib/components/ui/button"
  import { Checkbox } from "$lib/components/ui/checkbox"
  import { unstressed } from "$lib/popover/stress"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  const sent = $derived(sort.sent)
  const removing = $derived(sort.skipped.filter(({ keep }) => !keep).length)
</script>

<div class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center">
  <h1 class="text-3xl font-semibold tracking-tight">
    {sent === 0 ? "No cards sent" : `${sent} ${sent === 1 ? "card is" : "cards are"} in Anki`}
  </h1>
  {#if sort.skipped.length > 0}
    <div class="flex flex-col gap-2 text-start">
      <h2 class="text-muted-foreground text-sm font-medium">The AI skipped these</h2>
      <ul class="divide-y rounded-lg border">
        {#each sort.skipped as skipped (skipped.seed.id)}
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
            </label>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
  <div class="grid gap-2">
    {#if removing > 0}
      <Button size="lg" class="h-11 text-base" onclick={() => void sort.removeSkipped()}
        >Remove {removing}</Button
      >
    {/if}
    <Button
      size="lg"
      variant={removing > 0 ? "outline" : "default"}
      class="h-11 text-base"
      onclick={sort.close}
    >
      Back to kept words
    </Button>
  </div>
  {#if sort.error !== undefined}
    <p class="text-warning text-sm" role="alert">{sort.error}</p>
  {/if}
</div>
