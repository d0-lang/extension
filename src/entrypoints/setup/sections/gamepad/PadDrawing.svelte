<script lang="ts">
  import type { ClassValue } from "svelte/elements"
  import type { PadButton } from "$lib/subtitles/gamepad"

  /** A pad seen from above. The `pressed` buttons light up, and the right stick leans by `stick`, from -1 to 1. */
  let {
    pressed,
    stick,
    class: className,
  }: { pressed: ReadonlyArray<PadButton>; stick: number; class?: ClassValue } = $props()

  const FACE: Array<{ button: PadButton; label: string; x: number; y: number }> = [
    { button: "y", label: "Y", x: 236, y: 58 },
    { button: "x", label: "X", x: 214, y: 80 },
    { button: "b", label: "B", x: 258, y: 80 },
    { button: "a", label: "A", x: 236, y: 102 },
  ]
  const SHOULDERS: Array<{ button: PadButton; label: string; x: number }> = [
    { button: "lb", label: "LB", x: 56 },
    { button: "rb", label: "RB", x: 208 },
  ]
  /** The D-pad's arms, each turned from the one that points up. */
  const ARMS: Array<{ button: PadButton; turn: number }> = [
    { button: "up", turn: 0 },
    { button: "right", turn: 90 },
    { button: "down", turn: 180 },
    { button: "left", turn: 270 },
  ]
  /** How far a stick leans when pushed all the way. */
  const LEAN = 7

  const shape = (button: PadButton) => [
    "stroke-control",
    pressed.includes(button) ? "fill-primary" : "fill-background",
  ]
  const text = (button: PadButton) =>
    pressed.includes(button) ? "fill-primary-foreground" : "fill-muted-foreground"
</script>

<svg viewBox="0 0 320 200" class={className} stroke-width="1.5" aria-hidden="true">
  {#each SHOULDERS as { button, label, x } (button)}
    <rect {x} y="10" width="56" height="30" rx="10" class={shape(button)} />
    <text x={x + 28} y="24" class={text(button)}>{label}</text>
  {/each}
  <path
    d="M84 32h152c30 0 45 18 53 50l17 68c6 26-7 42-24 42-15 0-23-9-33-24l-9-14c-4-6-9-9-17-9H97c-8 0-13 3-17 9l-9 14c-10 15-18 24-33 24-17 0-30-16-24-42l17-68c8-32 23-50 53-50z"
    class="fill-card stroke-control"
  />
  <g class="fill-muted stroke-border">
    <circle cx="84" cy="80" r="20" />
    <circle cx="84" cy="80" r="13" class="fill-background" />
    <circle cx="196" cy="124" r="20" />
    <rect x="133" y="73" width="14" height="10" rx="5" class="fill-background" />
  </g>
  <circle
    cx="196"
    cy={124 + stick * LEAN}
    r="13"
    class={["stroke-control", stick === 0 ? "fill-background" : "fill-primary"]}
  />
  <g transform="translate(124 124)">
    {#each ARMS as { button, turn } (button)}
      <g transform="rotate({turn})">
        <path d="M-7-7v-13a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v13l-7 7z" class={shape(button)} />
        <path d="M-3.5-13.5 0-17.5 3.5-13.5z" class={text(button)} stroke="none" />
      </g>
    {/each}
  </g>
  <rect x="173" y="73" width="14" height="10" rx="5" class={shape("start")} />
  <text x="180" y="63" class="fill-muted-foreground small">Start</text>
  {#each FACE as { button, label, x, y } (button)}
    <circle cx={x} cy={y} r="12" class={shape(button)} />
    <text {x} {y} class={text(button)}>{label}</text>
  {/each}
</svg>

<style>
  text {
    font-size: 11px;
    font-weight: 600;
    text-anchor: middle;
    dominant-baseline: central;
    stroke: none;
  }

  .small {
    font-size: 9px;
    font-weight: 500;
  }
</style>
