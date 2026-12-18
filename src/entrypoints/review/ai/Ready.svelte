<script lang="ts">
  import { onMount } from "svelte"
  import Deck from "$lib/components/Deck.svelte"
  import { playDeck } from "$lib/components/deck"
  import Keycap from "$lib/components/Keycap.svelte"
  import { Button } from "$lib/components/ui/button"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  let icon = $state<HTMLElement>()
  const count = $derived(sort.aiSeeds.length)
  const go = $derived(sort.sendable.length)

  onMount(() => {
    const timer = setTimeout(() => playDeck(icon, "keep"), 300)
    return () => clearTimeout(timer)
  })
</script>

<div class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center">
  <span bind:this={icon} class="mx-auto" role="presentation" onmouseenter={() => playDeck(icon, "keep")}>
    <Deck class="text-muted-foreground size-20" />
  </span>
  <div class="flex flex-col gap-2">
    <h1 class="text-3xl font-semibold tracking-tight">{count} {count === 1 ? "card" : "cards"} ready</h1>
    {#if count > go}
      <p class="text-muted-foreground">
        Send all leaves the {count - go} with a meaning the AI wrote for you to check.
      </p>
    {/if}
  </div>
  <div class="grid gap-2">
    <Button
      size="lg"
      class="h-12 text-base"
      disabled={go === 0 || sort.sendingAll !== undefined}
      onclick={() => void sort.sendAll()}
    >
      {#if sort.sendingAll !== undefined}
        Sending {sort.sendingAll.done + 1} of {sort.sendingAll.of}…
      {:else}
        Send all {go}
        <span class="ms-1 flex gap-1"
          ><Keycap class="border-primary-foreground/40 text-primary-foreground">Ctrl</Keycap><Keycap
            class="border-primary-foreground/40 text-primary-foreground">Enter</Keycap
          ></span
        >
      {/if}
    </Button>
    <Button
      size="lg"
      variant="outline"
      class="h-12 text-base"
      disabled={count === 0 || sort.sendingAll !== undefined}
      onclick={() => sort.showCards()}
    >
      Check one by one <Keycap class="ms-1">Enter</Keycap>
    </Button>
  </div>
  {#if sort.error !== undefined}
    <p class="text-warning text-sm" role="alert">{sort.error}</p>
  {/if}
  <div class="text-muted-foreground flex justify-center gap-1.5 text-sm">
    <button
      type="button"
      class="cursor-pointer underline underline-offset-3"
      onclick={() => void sort.open()}
    >
      Paste another answer
    </button>
    <span>·</span>
    <button type="button" class="cursor-pointer underline underline-offset-3" onclick={sort.close}>
      Back to kept words
    </button>
  </div>
</div>
