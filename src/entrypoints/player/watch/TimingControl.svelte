<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { keepFocus } from "./keys"
  import Slider from "./Slider.svelte"
  import { MAX_SHIFT_MS, shiftBy, shiftLabel, SHIFT_STEP_MS } from "./timing"

  /** The subtitles' timing in the menu: a slider between the keys that do the same, which can be clicked too. */
  let { shiftMs, onShift }: { shiftMs: number; onShift: (ms: number) => void } = $props()

  const ends = [
    { key: "G", way: "earlier", title: "Earlier (G)", ms: -SHIFT_STEP_MS },
    { key: "H", way: "later", title: "Later (H)", ms: SHIFT_STEP_MS },
  ]
</script>

{#snippet step({ key, way, title, ms }: (typeof ends)[number])}
  <!-- Dark, as the menu is whatever the theme. -->
  <button
    type="button"
    class="dark flex shrink-0 cursor-pointer"
    aria-label="Subtitles {way}"
    aria-keyshortcuts={key}
    onmousedown={keepFocus}
    onclick={() => onShift(shiftBy(shiftMs, ms))}
  >
    <Keycap class="cursor-pointer" {title}>{key}</Keycap>
  </button>
{/snippet}

<div role="group" aria-label="Timing" class="px-2 py-1">
  <div class="flex min-h-6 items-center gap-2">
    <span class="font-medium">Timing</span>
    <span class="ml-auto text-xs tabular-nums opacity-80">{shiftLabel(shiftMs)}</span>
    {#if shiftMs !== 0}
      <button
        type="button"
        class="text-link dark cursor-pointer rounded px-1 text-xs hover:bg-white/15"
        onmousedown={keepFocus}
        onclick={() => onShift(0)}
      >
        Reset
      </button>
    {/if}
  </div>
  <div class="mt-1 flex items-center gap-2">
    {@render step(ends[0]!)}
    <Slider
      bind:value={() => shiftMs, onShift}
      min={-MAX_SHIFT_MS}
      max={MAX_SHIFT_MS}
      step={SHIFT_STEP_MS}
      label="Subtitle timing"
      filled={0}
      class="min-w-0 flex-1"
    />
    {@render step(ends[1]!)}
  </div>
  <div class="-mt-1 flex justify-between px-7 text-[11px] leading-none opacity-60">
    <span>Earlier</span>
    <span>Later</span>
  </div>
</div>
