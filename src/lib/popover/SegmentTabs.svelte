<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { dip, glider } from "./motion"
  import { partsRunLeft, pickableParts, type Split } from "./reply"

  let {
    split,
    tab,
    pick,
    byPad = false,
  }: {
    split: Split
    tab: number
    pick: (tab: number) => void
    /** Whether a gamepad opened the popover, so its buttons show in place of the keys. */
    byPad?: boolean
  } = $props()

  /** A and D only step when there is another part to go to. */
  const stepping = $derived(pickableParts(split).length > 1)

  /** An Arabic word starts on the right. A stays the key for left, so there it goes to the next part. */
  const runLeft = $derived(partsRunLeft(split))

  let left = $state<HTMLElement | null>(null)
  let right = $state<HTMLElement | null>(null)

  /** Sinks the keycap of a real A or D. */
  export const press = (step: 1 | -1) => dip(step === 1 ? right : left)

  const glide = glider()

  const tabClass = (active: boolean) => [
    "relative h-6 cursor-pointer rounded-md px-1 font-medium",
    active ? "text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
  ]
</script>

<!-- Outside the scroller, so it stays in view while the entries scroll. -->
<div class="flex shrink-0 items-center gap-2 border-b px-2.5 py-1.5">
  {#if stepping}
    <Keycap
      bind:ref={left}
      class={["shrink-0", !byPad && "touch:hidden"]}
      title={runLeft ? "Next part" : "Previous part"}>{byPad ? "LB" : "A"}</Keycap
    >
  {/if}
  <!-- Right to left, the row's end is its left, where the entries under it start. -->
  <div
    class={[
      "relative isolate flex min-w-0 flex-1 flex-wrap items-center gap-x-0.5 gap-y-0.5",
      runLeft && "justify-end",
    ]}
    dir={runLeft ? "rtl" : undefined}
    role="tablist"
  >
    {#each split.parts as part, partIndex (partIndex)}
      {@const clicked = split.clicked.includes(partIndex)}
      {#if partIndex > 0}<span class="text-muted-foreground" aria-hidden="true">+</span>{/if}
      {#if part.entries.length === 0}
        <span class={["text-muted-foreground/70 px-0", clicked && "underline underline-offset-4"]}
          >{part.text}</span
        >
      {:else}
        <button
          type="button"
          role="tab"
          aria-selected={tab === partIndex}
          class={[tabClass(tab === partIndex), clicked && "underline decoration-2 underline-offset-4"]}
          title={clicked ? "The part you looked up" : undefined}
          onclick={() => pick(partIndex)}
        >
          {#if tab === partIndex}
            <!-- Behind every button, so it glides under their names. -->
            <span
              {@attach glide}
              class="bg-muted absolute inset-y-0 left-0 -z-10 w-full rounded-md"
              aria-hidden="true"
            ></span>
          {/if}
          {part.text}
        </button>
      {/if}
    {/each}
  </div>
  {#if stepping}
    <Keycap
      bind:ref={right}
      class={["shrink-0", !byPad && "touch:hidden"]}
      title={runLeft ? "Previous part" : "Next part"}>{byPad ? "RB" : "D"}</Keycap
    >
  {/if}
</div>
