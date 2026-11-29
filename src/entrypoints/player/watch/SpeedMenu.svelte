<script lang="ts">
  import GaugeIcon from "@lucide/svelte/icons/gauge"
  import { keepFocus } from "./keys"
  import KeyedSlider from "./KeyedSlider.svelte"
  import { MAX_SPEED, MIN_SPEED, speedBy, speedLabel, SPEED_STEP, USUAL_SPEED } from "./speed.svelte"

  /** The speed button, named after the speed, with a menu to change it. */
  let {
    open = $bindable(),
    speed,
    onSpeed,
  }: {
    open: boolean
    speed: number
    onSpeed: (speed: number) => void
  } = $props()

  let menu: HTMLDivElement | undefined = $state()
  let trigger: HTMLButtonElement | undefined = $state()
</script>

<svelte:window
  onpointerdown={(event) => {
    if (open && menu !== undefined && !event.composedPath().includes(menu)) {
      open = false
    }
  }}
  onkeydown={(event) => {
    if (open && event.key === "Escape") {
      // Focus in the panel would be lost with it.
      if (menu?.contains(document.activeElement)) {
        trigger?.focus()
      }
      open = false
    }
  }}
/>

<!-- On a phone the panel goes by the bar's edge, as from the button it would reach past the screen's. -->
<div bind:this={menu} class="relative max-sm:static">
  <button
    bind:this={trigger}
    type="button"
    class="flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-sm tabular-nums hover:bg-white/15"
    aria-label="Speed {speedLabel(speed)}"
    aria-haspopup="menu"
    aria-expanded={open}
    onmousedown={keepFocus}
    onclick={() => {
      open = !open
    }}
  >
    <GaugeIcon class="size-5 shrink-0 max-sm:hidden" />
    {speedLabel(speed)}
  </button>
  {#if open}
    <div
      role="menu"
      class="absolute right-0 bottom-full mb-2 w-72 max-w-[calc(100vw-1rem)] rounded-lg max-sm:right-2 bg-neutral-900/95 p-1 text-sm shadow-lg ring-1 ring-white/10"
    >
      <KeyedSlider
        title="Speed"
        value={speed}
        shown={speedLabel(speed)}
        usual={USUAL_SPEED}
        min={MIN_SPEED}
        max={MAX_SPEED}
        step={SPEED_STEP}
        down={{ action: "slower", key: "<", name: "Slower" }}
        up={{ action: "faster", key: ">", name: "Faster" }}
        onChange={(next) => onSpeed(speedBy(next, 0))}
      />
    </div>
  {/if}
</div>
