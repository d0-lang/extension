<script lang="ts">
  import { keepFocus } from "./keys"
  import Slider from "./Slider.svelte"
  import { MAX_SHIFT_MS, shiftBy, shiftLabel, SHIFT_STEP_MS } from "./timing"

  /** The subtitles' timing in the menu: a slider between buttons named after the keys that do the same. */
  let { shiftMs, onShift }: { shiftMs: number; onShift: (ms: number) => void } = $props()

  const key =
    "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/30 text-[11px] hover:bg-white/15"
</script>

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
    <button
      type="button"
      class={key}
      aria-label="Subtitles earlier"
      aria-keyshortcuts="G"
      title="Earlier (G)"
      onmousedown={keepFocus}
      onclick={() => onShift(shiftBy(shiftMs, -SHIFT_STEP_MS))}
    >
      G
    </button>
    <Slider
      bind:value={() => shiftMs, onShift}
      min={-MAX_SHIFT_MS}
      max={MAX_SHIFT_MS}
      step={SHIFT_STEP_MS}
      label="Subtitle timing"
      filled={0}
      class="min-w-0 flex-1"
    />
    <button
      type="button"
      class={key}
      aria-label="Subtitles later"
      aria-keyshortcuts="H"
      title="Later (H)"
      onmousedown={keepFocus}
      onclick={() => onShift(shiftBy(shiftMs, SHIFT_STEP_MS))}
    >
      H
    </button>
  </div>
  <div class="-mt-1 flex justify-between px-8 text-[11px] leading-none opacity-60">
    <span>Earlier</span>
    <span>Later</span>
  </div>
</div>
