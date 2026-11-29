<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { actionOf, keepFocus } from "./keys"
  import Slider from "./Slider.svelte"
  import { MAX_SHIFT_MS, shiftBy, shiftLabel, SHIFT_STEP_MS } from "./timing"

  /** The subtitles' timing in the menu: a slider between the keys that do the same, which can be clicked too. */
  let { shiftMs, onShift }: { shiftMs: number; onShift: (ms: number) => void } = $props()

  /** The key just pressed or clicked, lit for a moment. */
  let lit = $state<string>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const flash = (way: string) => {
    clearTimeout(timer)
    lit = way
    timer = setTimeout(() => (lit = undefined), 350)
  }

  const ends = [
    { key: "G", way: "earlier", title: "Earlier (G)", ms: -SHIFT_STEP_MS },
    { key: "H", way: "later", title: "Later (H)", ms: SHIFT_STEP_MS },
  ]
</script>

<!-- Captured, since the player's own listener takes the press, after which it is no longer one of its actions. -->
<svelte:window
  onkeydowncapture={(event) => {
    const action = actionOf(event)
    if (action === "earlier" || action === "later") {
      flash(action)
    }
  }}
/>

{#snippet step({ key, way, title, ms }: (typeof ends)[number])}
  <!-- Dark, as the menu is whatever the theme. -->
  <button
    type="button"
    class="dark flex shrink-0 cursor-pointer"
    aria-label="Subtitles {way}"
    aria-keyshortcuts={key}
    onmousedown={keepFocus}
    onclick={() => {
      flash(way)
      onShift(shiftBy(shiftMs, ms))
    }}
  >
    <!-- Lights and sinks at once, and the colour fades slowly, so quick presses read as one. -->
    <Keycap
      class={[
        "cursor-pointer",
        lit === way
          ? "border-link/45 bg-link/15 translate-y-px border-b duration-50 [transition-property:translate,border-width,background-color,border-color]"
          : "[transition:translate_100ms,border-width_100ms,background-color_600ms,border-color_600ms]",
      ]}
      {title}>{key}</Keycap
    >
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
