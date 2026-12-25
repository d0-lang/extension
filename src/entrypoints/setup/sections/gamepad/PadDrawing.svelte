<script lang="ts">
  import type { ClassValue } from "svelte/elements"
  import type { PadButton } from "$lib/subtitles/gamepad"

  /** A pad seen from the front. The `pressed` buttons light up, and the right stick leans by `stick`, from -1 to 1. */
  let {
    pressed,
    stick,
    class: className,
  }: { pressed: ReadonlyArray<PadButton>; stick: number; class?: ClassValue } = $props()

  const BODY =
    "M200 54C180 54 166 53 152 49C134 43 112 42 94 49C72 58 60 74 52 98C40 134 31 176 31 212C31 242 44 260 64 260C85 260 96 242 108 224C118 208 130 200 150 200C166 200 184 200 200 200C216 200 234 200 250 200C270 200 282 208 292 224C304 242 315 260 336 260C356 260 369 242 369 212C369 176 360 134 348 98C340 74 328 58 306 49C288 42 266 43 248 49C234 53 220 54 200 54z"
  /** The triggers stand behind the bumpers, so they are drawn first. */
  const SHOULDERS: Array<{ button: PadButton; label: string; x: number; y: number; path: string }> = [
    { button: "lt", label: "LT", x: 115, y: 14, path: "M78 58C78 26 88 3 108 1C128 0 140 6 144 20L148 50z" },
    {
      button: "rt",
      label: "RT",
      x: 285,
      y: 14,
      path: "M322 58C322 26 312 3 292 1C272 0 260 6 256 20L252 50z",
    },
    {
      button: "lb",
      label: "LB",
      x: 119,
      y: 35.5,
      path: "M64 78C70 48 88 29 116 26C136 24 152 30 159 43C161 48 160 53 158 58L150 70z",
    },
    {
      button: "rb",
      label: "RB",
      x: 281,
      y: 35.5,
      path: "M336 78C330 48 312 29 284 26C264 24 248 30 241 43C239 48 240 53 242 58L250 70z",
    },
  ]
  const FACE: Array<{ button: PadButton; label: string; x: number; y: number }> = [
    { button: "y", label: "Y", x: 288, y: 82 },
    { button: "x", label: "X", x: 264, y: 106 },
    { button: "b", label: "B", x: 312, y: 106 },
    { button: "a", label: "A", x: 288, y: 130 },
  ]
  const CROSS =
    "M-7-18a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v11h11a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-11v11a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3v-11h-11a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3h11z"
  /** The D-pad's arms, each turned from the one that points up. */
  const ARMS: Array<{ button: PadButton; turn: number }> = [
    { button: "up", turn: 0 },
    { button: "right", turn: 90 },
    { button: "down", turn: 180 },
    { button: "left", turn: 270 },
  ]
  /** How far a stick leans when pushed all the way. */
  const LEAN = 7

  const isOn = (button: PadButton) => pressed.includes(button)
</script>

{#snippet stickAt(x: number, y: number, lean: number)}
  <circle cx={x} cy={y} r="27" class="well" />
  <g class={["key", lean !== 0 && "on"]} transform="translate({x} {y + lean * LEAN})">
    <circle r="19" />
    <circle r="13" class="ring" />
  </g>
{/snippet}

<svg viewBox="28 -1 344 263" class={className} aria-hidden="true">
  {#each SHOULDERS as { button, label, x, y, path } (button)}
    <g class={["key", isOn(button) && "on"]}>
      <path d={path} />
      <text {x} {y}>{label}</text>
    </g>
  {/each}
  <path d={BODY} class="body" />

  <!-- Not used, so they never light up. -->
  <circle cx="200" cy="82" r="11" class="well" />
  <rect x="168" y="102" width="15" height="9" rx="4.5" class="well" />
  {@render stickAt(112, 106, 0)}

  {@render stickAt(247, 160, stick)}
  <circle cx="153" cy="160" r="27" class="well" />
  <g transform="translate(153 160)">
    <path d={CROSS} class="key" />
    {#each ARMS as { button, turn } (button)}
      <g class={["key", isOn(button) && "on"]} transform="rotate({turn})">
        {#if isOn(button)}<path d="M-7-18a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v11l-7 7-7-7z" />{/if}
        <path d="M-3-12.5 0-16l3 3.5z" class="arrow" />
      </g>
    {/each}
  </g>
  <g class={["key", isOn("start") && "on"]}>
    <rect x="217" y="102" width="15" height="9" rx="4.5" />
  </g>
  <text x="224.5" y="121" class="small">Start</text>
  {#each FACE as { button, label, x, y } (button)}
    <g class={["key", isOn(button) && "on"]}>
      <circle cx={x} cy={y} r="13" />
      <text {x} {y}>{label}</text>
    </g>
  {/each}
</svg>

<style>
  svg {
    --body: oklch(0.97 0 0);
    --well: oklch(0.91 0 0);
    --key: oklch(1 0 0);
    --line: oklch(0.8 0 0);
    --label: oklch(0.45 0 0);
  }

  :global(.dark) svg {
    --body: oklch(0.225 0 0);
    --well: oklch(0.16 0 0);
    --key: oklch(0.3 0 0);
    --line: oklch(0.42 0 0);
    --label: oklch(0.75 0 0);
  }

  .body {
    fill: var(--body);
    stroke: var(--line);
  }

  .well {
    fill: var(--well);
  }

  .key {
    fill: var(--key);
    stroke: var(--line);
  }

  .on {
    --key: var(--sidebar-primary);
    --label: oklch(1 0 0);
  }

  .ring {
    fill: none;
    opacity: 0.6;
  }

  .on .ring {
    stroke: var(--label);
  }

  .arrow {
    fill: var(--label);
    stroke: var(--label);
    stroke-linejoin: round;
  }

  text {
    fill: var(--label);
    stroke: none;
    font-size: 12px;
    font-weight: 600;
    text-anchor: middle;
    dominant-baseline: central;
  }

  .small {
    font-size: 8.5px;
  }
</style>
