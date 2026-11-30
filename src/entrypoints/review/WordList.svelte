<script lang="ts">
  import { flip } from "svelte/animate"
  import { prefersReducedMotion } from "svelte/motion"
  import { fly } from "svelte/transition"
  import Stressed from "$lib/popover/Stressed.svelte"
  import { cn } from "$lib/utils"
  import type { CardSeed } from "$lib/storage"
  import type { Leave } from "./review.svelte"

  let {
    seeds,
    current,
    show,
    left,
    class: className,
  }: {
    seeds: Array<CardSeed>
    current: string | undefined
    show: (id: string) => void
    /** The word last sent or dropped, which leaves the list the way it went. */
    left?: { id: string; how: Leave }
    class?: string
  } = $props()

  /** A word sent slides up out of the list, like a card off the pile, and the rest close up. */
  const motion = $derived(prefersReducedMotion.current ? 0 : 250)

  /** A word dropped slides off to the right instead, as its card does. */
  const away = (id: string) => (left?.id === id && left.how === "drop" ? { x: 24 } : { y: -12 })
</script>

<ul class={cn("flex flex-col gap-0.5", className)} aria-label="Kept words">
  {#each seeds as seed (seed.id)}
    {@const lemma = seed.entries[seed.entry]?.lemma ?? seed.word}
    <li animate:flip={{ duration: motion }} out:fly={{ ...away(seed.id), duration: motion }}>
      <button
        type="button"
        class={[
          "flex w-full cursor-pointer flex-col rounded-md px-3 py-2 text-left",
          seed.id === current ? "bg-accent" : "hover:bg-accent/60",
        ]}
        aria-current={seed.id === current}
        onclick={() => show(seed.id)}
      >
        <span class="flex items-baseline justify-between gap-2">
          <span class="truncate text-sm font-medium" dir="auto"><Stressed text={lemma} /></span>
          <span class="text-muted-foreground shrink-0 text-xs">{seed.lang.split("_", 1)[0]}</span>
        </span>
        <span class="text-muted-foreground truncate text-xs" dir="auto"
          >{seed.sentence?.text ?? seed.page.title}</span
        >
      </button>
    </li>
  {/each}
</ul>
