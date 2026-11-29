<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { actionOf, keepFocus, type PlayerAction } from "./keys"
  import Slider from "./Slider.svelte"

  /** One way the value goes: the player's action for it, its key, and what it is called, like "Earlier". */
  type End = { action: PlayerAction; key: string; name: string }

  /** A setting in a menu: a slider between the keys that move it a step, which can be clicked too. */
  let {
    title,
    value,
    shown,
    usual,
    min,
    max,
    step,
    down,
    up,
    onChange,
  }: {
    title: string
    value: number
    /** `value` in words. */
    shown: string
    /** What Reset goes back to. */
    usual: number
    min: number
    max: number
    step: number
    down: End
    up: End
    onChange: (value: number) => void
  } = $props()

  /** The key just pressed or clicked, lit for a moment. */
  let lit = $state<PlayerAction>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const flash = (action: PlayerAction) => {
    clearTimeout(timer)
    lit = action
    timer = setTimeout(() => (lit = undefined), 350)
  }
</script>

<!-- Captured, since the player's own listener takes the press, after which it is no longer one of its actions. -->
<svelte:window
  onkeydowncapture={(event) => {
    const action = actionOf(event)
    if (action === down.action || action === up.action) {
      flash(action)
    }
  }}
/>

{#snippet end({ action, key, name }: End, by: number)}
  <!-- Dark, as the menu is whatever the theme. -->
  <button
    type="button"
    class="dark flex shrink-0 cursor-pointer"
    aria-label="{title}: {name.toLowerCase()}"
    aria-keyshortcuts={key}
    onmousedown={keepFocus}
    onclick={() => {
      flash(action)
      onChange(Math.max(min, Math.min(max, value + by)))
    }}
  >
    <!-- Lights and sinks at once, and the colour fades slowly, so quick presses read as one. -->
    <Keycap
      class={[
        "cursor-pointer",
        lit === action
          ? "border-link/45 bg-link/15 translate-y-px border-b duration-50 [transition-property:translate,border-width,background-color,border-color]"
          : "[transition:translate_100ms,border-width_100ms,background-color_600ms,border-color_600ms]",
      ]}
      title="{name} ({key})">{key}</Keycap
    >
  </button>
{/snippet}

<div role="group" aria-label={title} class="px-2 py-1">
  <div class="flex min-h-6 items-center gap-2">
    <span class="font-medium">{title}</span>
    <span class="ml-auto text-xs tabular-nums opacity-80">{shown}</span>
    {#if value !== usual}
      <button
        type="button"
        class="text-link dark cursor-pointer rounded px-1 text-xs hover:bg-white/15"
        onmousedown={keepFocus}
        onclick={() => onChange(usual)}
      >
        Reset
      </button>
    {/if}
  </div>
  <div class="mt-1 flex items-center gap-2">
    {@render end(down, -step)}
    <Slider
      bind:value={() => value, onChange}
      {min}
      {max}
      {step}
      label={title}
      filled={0}
      class="min-w-0 flex-1"
    />
    {@render end(up, step)}
  </div>
  <div class="-mt-1 flex justify-between px-7 text-[11px] leading-none opacity-60">
    <span>{down.name}</span>
    <span>{up.name}</span>
  </div>
</div>
