<script lang="ts">
  import { flick } from "./motion"

  /**
   * A gamepad's left or right stick from above, pushed to the `side` that does what `title` says, -1 for left. Without
   * a title it goes with text that says it.
   */
  let { stick = "L", side, title }: { stick?: "L" | "R"; side: 1 | -1; title?: string } = $props()

  /** How far the cap leans, in the drawing's units. */
  const LEAN = 2.5

  let cap = $state<SVGGElement>()

  /** Moves the cap as the real stick is pushed. */
  export const push = () => flick(cap, -side * LEAN)
</script>

<span
  class={["text-muted-foreground shrink-0", title !== undefined && "cursor-help"]}
  role={title === undefined ? undefined : "img"}
  aria-label={title}
  {title}
>
  <svg class="size-6" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="11" class="stroke-foreground/20 fill-none" />
    <g bind:this={cap}>
      <circle cx={12 + side * LEAN} cy="12" r="8" class="fill-muted stroke-current" />
      <text
        x={12 + side * LEAN}
        y="12"
        text-anchor="middle"
        dominant-baseline="central"
        class="fill-current text-[10px] font-semibold">{stick}</text
      >
    </g>
  </svg>
</span>
