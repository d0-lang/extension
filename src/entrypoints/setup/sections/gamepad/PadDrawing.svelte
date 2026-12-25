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
  /** Bars along the pad's shoulders, the triggers above the bumpers. `path` runs through a bar's middle. */
  const SHOULDERS: Array<{ button: PadButton; label: string; at: string; path: string }> = [
    {
      button: "lt",
      label: "LT",
      at: "translate(101 17) rotate(-10.6)",
      path: "M138.9 16.3C133.1 15.5 127.3 15.1 121.4 15.1C115.4 15.1 109.4 15.6 103.4 16.6C97.3 17.6 91.3 19.1 85.5 21.2C78.7 23.7 72.2 27 66.2 30.9",
    },
    {
      button: "rt",
      label: "RT",
      at: "translate(299 17) rotate(10.6)",
      path: "M261.1 16.3C266.9 15.5 272.7 15.1 278.6 15.1C284.6 15.1 290.6 15.6 296.6 16.6C302.7 17.6 308.7 19.1 314.5 21.2C321.3 23.7 327.8 27 333.8 30.9",
    },
    {
      button: "lb",
      label: "LB",
      at: "translate(100.1 35.6) rotate(-13.6)",
      path: "M149.9 36.9C142.3 34.8 134.4 33.6 126.5 33.2C118.4 32.9 110.3 33.4 102.4 35.1C93.9 36.9 85.7 40.1 78.2 44.6C70.5 49.2 63.7 55.2 58.1 62.3",
    },
    {
      button: "rb",
      label: "RB",
      at: "translate(299.9 35.6) rotate(13.6)",
      path: "M250.1 36.9C257.7 34.8 265.6 33.6 273.5 33.2C281.6 32.9 289.7 33.4 297.6 35.1C306.1 36.9 314.3 40.1 321.8 44.6C329.5 49.2 336.3 55.2 341.9 62.3",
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

<svg viewBox="28 6 344 256" class={className} aria-hidden="true">
  {#each SHOULDERS as { button, label, at, path } (button)}
    <g class={["key", isOn(button) && "on"]}>
      <path d={path} class="edge" />
      <path d={path} class="bar" />
      <text transform={at} class="shoulder">{label}</text>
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

  .bar,
  .edge {
    fill: none;
    stroke-linecap: round;
  }

  .edge {
    stroke-width: 16;
  }

  .bar {
    stroke: var(--key);
    stroke-width: 14;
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

  .shoulder {
    font-size: 10px;
  }

  .small {
    font-size: 8.5px;
  }
</style>
