<script lang="ts">
  import { prefersReducedMotion } from "svelte/motion"
  import Keycap from "$lib/components/Keycap.svelte"
  import { Button } from "$lib/components/ui/button"
  import Hand from "./Hand.svelte"
  import { emptyHand } from "./hand"
  import type { AiSort } from "./sort.svelte"

  let { sort }: { sort: AiSort } = $props()

  const count = $derived(sort.aiSeeds.length)
  const go = $derived(sort.sendable.length)

  /** The title's count, which holds while the cards go, as the button counts them. */
  let ready = $state(0)
  $effect.pre(() => {
    if (sort.sendingAll === undefined && sort.view === "ready") {
      ready = count
    }
  })

  /** Once Send all has sent every card, the last ones fly off as the rest of the screen clears. */
  const clear = (screen: HTMLElement) => {
    if (sort.view !== "done" || prefersReducedMotion.current) {
      return { duration: 0 }
    }
    let duration = 0
    for (const part of screen.children) {
      if (part instanceof HTMLElement && part.dataset.hand !== undefined) {
        duration = emptyHand(part)
      } else {
        part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" })
      }
    }
    // Several cards sent at once leave one by one, which takes longer than `Done` waits by itself.
    screen.parentElement?.style.setProperty("--cleared", `${duration}ms`)
    return { duration }
  }
</script>

<div
  out:clear|global
  class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center"
>
  <Hand {count} />
  <div class="flex flex-col gap-2">
    <h1 class="text-3xl font-semibold tracking-tight">{ready} {ready === 1 ? "card" : "cards"} ready</h1>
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
        <span class="touch:hidden ms-1 flex gap-1"
          ><Keycap class="border-primary-foreground/40 text-primary-foreground touch:hidden">Ctrl</Keycap
          ><Keycap class="border-primary-foreground/40 text-primary-foreground touch:hidden">Enter</Keycap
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
      Check one by one <Keycap class="touch:hidden ms-1">Enter</Keycap>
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
