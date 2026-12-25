<script lang="ts">
  import { onMount } from "svelte"
  import Keycap from "$lib/components/Keycap.svelte"
  import { KbdGroup } from "$lib/components/ui/kbd"
  import { reportPagePath } from "$lib/report-page"
  import type { PadButton } from "$lib/subtitles/gamepad"
  import SectionTitle from "../../layout/SectionTitle.svelte"
  import { LivePads } from "./live.svelte"
  import PadDrawing from "./PadDrawing.svelte"

  /** What the buttons do, with subtitles on screen. `does` says it for one button, where the row is about two. */
  type Row = { action: string; buttons: Array<{ button: PadButton; label: string; does?: string }> }

  const rows: Array<Row> = [
    {
      action: "Pick a word and move between words",
      buttons: [
        { button: "left", label: "◀", does: "Pick a word, or go to the one on the left" },
        { button: "right", label: "▶", does: "Pick a word, or go to the one on the right" },
      ],
    },
    {
      action: "Go to the line before or after",
      buttons: [
        { button: "up", label: "▲", does: "Play the line again, or go to the one before" },
        { button: "down", label: "▼", does: "Go to the next line" },
      ],
    },
    { action: "Look up the word, or play and pause", buttons: [{ button: "a", label: "A" }] },
    { action: "Go back to the word, then to the video", buttons: [{ button: "b", label: "B" }] },
    { action: "Play and pause", buttons: [{ button: "start", label: "Start" }] },
    {
      action: "Play the pronunciation",
      buttons: [
        { button: "lt", label: "LT" },
        { button: "x", label: "X" },
      ],
    },
    {
      action: "Keep the word for Anki, when Anki is on",
      buttons: [
        { button: "rt", label: "RT" },
        { button: "y", label: "Y" },
      ],
    },
    {
      action: "Skip 5 seconds back or forward",
      buttons: [
        { button: "lb", label: "LB", does: "Skip 5 seconds back" },
        { button: "rb", label: "RB", does: "Skip 5 seconds forward" },
      ],
    },
  ]

  const live = new LivePads()
  onMount(live.watch)

  const pads = $derived(live.shown.pads)
  const readable = $derived(pads.some((pad) => pad.readable))
  const names = $derived([...new Set(pads.map((pad) => pad.name))].join(", "))

  const doesOf = (wanted: PadButton): string | undefined =>
    rows
      .flatMap(({ action, buttons }) => buttons.map(({ button, does }) => ({ button, does: does ?? action })))
      .find(({ button }) => button === wanted)?.does

  const said = $derived(
    live.shown.stick !== 0
      ? "Scroll the popover"
      : live.last === undefined
        ? "Press a button to see what it does."
        : live.last === "other"
          ? "That button does nothing in DaDict."
          : doesOf(live.last),
  )
</script>

<section class="flex max-w-2xl flex-col gap-5">
  <SectionTitle title="Gamepad" />
  <p class="text-muted-foreground text-sm">
    Use a gamepad to look up words in subtitles, on YouTube and in video files.
  </p>
  <div class="flex flex-col items-center gap-3 rounded-lg border p-4">
    <div class="flex min-h-5 items-center gap-2 text-sm">
      <span
        class={[
          "size-2 shrink-0 rounded-full",
          readable ? "bg-success" : pads.length > 0 ? "bg-warning" : "bg-muted-foreground/40",
        ]}
        aria-hidden="true"
      ></span>
      <p class="font-medium" role="status">
        {pads.length === 0 ? "Connect a gamepad and press any button on it" : names}
      </p>
    </div>
    <PadDrawing
      pressed={live.shown.pressed}
      stick={live.shown.stick}
      class={["w-full max-w-90 transition-opacity motion-reduce:transition-none", !readable && "opacity-50"]}
    />
    <!-- As tall as its longest text, so the drawing stays put. -->
    <p class="text-muted-foreground flex min-h-10 items-center text-center text-sm">
      {#if pads.length > 0 && !readable}
        <span>
          Your browser does not say which button is which on this gamepad, so it does not work here yet.
          <a
            href={browser.runtime.getURL(reportPagePath(undefined))}
            target="_blank"
            class="text-foreground underline underline-offset-2">Tell us about it</a
          >.
        </span>
      {:else if readable}
        {said}
      {/if}
    </p>
  </div>
  <dl class="flex flex-col divide-y rounded-lg border">
    {#each rows as { action, buttons } (action)}
      <div class="flex items-center justify-between gap-4 px-4 py-2.5">
        <dt class="text-sm">{action}</dt>
        <dd class="shrink-0">
          <KbdGroup>
            {#each buttons as { button, label }, index (button)}
              {#if index > 0}<span class="text-muted-foreground text-xs">/</span>{/if}
              <Keycap
                class={live.shown.pressed.includes(button)
                  ? "bg-primary text-primary-foreground border-primary"
                  : undefined}>{label}</Keycap
              >
            {/each}
          </KbdGroup>
        </dd>
      </div>
    {/each}
    <div class="flex items-center justify-between gap-4 px-4 py-2.5">
      <dt class="text-sm">Scroll the popover</dt>
      <dd class={["shrink-0 text-sm", live.shown.stick === 0 ? "text-muted-foreground" : "text-link"]}>
        Right stick
      </dd>
    </div>
  </dl>
</section>
