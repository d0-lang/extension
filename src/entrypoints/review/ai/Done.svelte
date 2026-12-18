<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { Button } from "$lib/components/ui/button"
  import { Checkbox } from "$lib/components/ui/checkbox"
  import { unstressed } from "$lib/popover/stress"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  const sent = $derived(sort.sent)
</script>

<div class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center">
  <h1 class="text-3xl font-semibold tracking-tight">
    {sent === 0 ? "No cards sent" : `${sent} ${sent === 1 ? "card is" : "cards are"} in Anki`}
  </h1>
  {#if sort.skipped.length > 0}
    <div class="flex flex-col gap-2 text-start">
      <h2 class="text-muted-foreground text-sm font-medium">The AI skipped these</h2>
      <ul class="divide-y rounded-lg border">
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
    </div>
  {/if}
  <div class="grid gap-2">
    {#if sort.removing > 0}
      <Button size="lg" class="h-11 text-base" onclick={() => void sort.removeSkipped()}>
        Remove {sort.removing}
        <Keycap class="border-primary-foreground/40 text-primary-foreground ms-1">Enter</Keycap>
      </Button>
    {/if}
    <!-- Enter goes back too once nothing is left to remove. -->
    <Button
      size="lg"
      variant={sort.removing > 0 ? "outline" : "default"}
      class="h-11 text-base"
      onclick={sort.close}
    >
      Back to kept words
      {#if sort.removing > 0}
        <Keycap class="ms-1">Esc</Keycap>
      {:else}
        <Keycap class="border-primary-foreground/40 text-primary-foreground ms-1">Enter</Keycap>
      {/if}
    </Button>
  </div>
  {#if sort.error !== undefined}
    <p class="text-warning text-sm" role="alert">{sort.error}</p>
  {/if}
</div>
