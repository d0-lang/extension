<script lang="ts">
  import { onMount } from "svelte"
  import Keycap from "$lib/components/Keycap.svelte"
  import { KbdGroup } from "$lib/components/ui/kbd"
  import { ToggleGroupItem } from "$lib/components/ui/toggle-group"
  import { reportPagePath } from "$lib/report-page"
  import { getPadTextScale, PAD_TEXT_SCALES, setPadTextScale } from "$lib/storage"
  import type { PadButton } from "$lib/subtitles/gamepad"
  import Choice from "../../controls/Choice.svelte"
  import SectionTitle from "../../layout/SectionTitle.svelte"
  import { LivePads } from "./live.svelte"
  import PadDrawing from "./PadDrawing.svelte"

  /** `does` says it for one button, where the row is about two or it does another thing in the popover. */
  type Row = {
    action: string
    /** Before the buttons, like the stick they are sides of. */
    on?: string
    buttons: Array<{ button: PadButton; label: string; does?: string }>
  }

  const groups: Array<{ name: string; rows: Array<Row> }> = [
    {
      name: "In subtitles",
      rows: [
        {
          action: "Pick the word being said, then move between words",
          buttons: [
            { button: "left", label: "◀", does: "Pick the word being said, or go to the one on the left" },
            { button: "right", label: "▶", does: "Pick the word being said, or go to the one on the right" },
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
          action: "Skip 5 seconds back or forward",
          buttons: [
            {
              button: "lb",
              label: "LB",
              does: "Skip 5 seconds back. In the popover, go to the part of the word on the left",
            },
            {
              button: "rb",
              label: "RB",
              does: "Skip 5 seconds forward. In the popover, go to the part of the word on the right",
            },
          ],
        },
      ],
    },
    {
      name: "In the popover",
      rows: [
        {
          action: "Move between the parts of a word",
          buttons: [
            { button: "lb", label: "LB" },
            { button: "rb", label: "RB" },
          ],
        },
        {
          action: "Use the previous or next language at the bottom",
          on: "Left stick",
          buttons: [
            { button: "stickLeft", label: "◀", does: "Use the previous language in the popover" },
            { button: "stickRight", label: "▶", does: "Use the next language in the popover" },
          ],
        },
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
          action: "Read what the tags beside a word mean",
          on: "Right stick",
          buttons: [
            { button: "rightStickLeft", label: "◀", does: "Read the tag before in the popover" },
            { button: "rightStickRight", label: "▶", does: "Read the next tag in the popover" },
          ],
        },
        // The stick is not a button, so the list lights it by itself.
        { action: "Scroll", on: "Right stick", buttons: [] },
      ],
    },
  ]

  const live = new LivePads()
  onMount(live.watch)

  /** Unset until it is read, so the default does not show first and then change. */
  let textScale = $state<number>()
  onMount(async () => {
    textScale = await getPadTextScale()
  })

  const onTextScale = async (next: string) => {
    textScale = Number(next)
    await setPadTextScale(textScale)
  }

  const pads = $derived(live.shown.pads)
  const readable = $derived(pads.some((pad) => pad.readable))
  const names = $derived([...new Set(pads.map((pad) => pad.name))].join(", "))

  const doesOf = (wanted: PadButton): string | undefined =>
    groups
      .flatMap(({ rows }) => rows)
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
  <div class="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4">
    <div class="flex flex-col gap-0.5">
      <p class="text-sm font-medium">Popover size</p>
      <p class="text-muted-foreground text-sm">For words you look up with the gamepad.</p>
    </div>
    <Choice
      variant="outline"
      size="sm"
      class={[textScale === undefined && "invisible"]}
      value={String(textScale)}
      onPick={(next) => void onTextScale(next)}
      aria-label="Popover size"
    >
      {#each PAD_TEXT_SCALES as scale (scale)}
        <ToggleGroupItem value={String(scale)}>{Math.round(scale * 100)}%</ToggleGroupItem>
      {/each}
    </Choice>
  </div>
  {#each groups as { name, rows } (name)}
    <div class="flex flex-col gap-2">
      <h2 class="text-muted-foreground text-sm font-medium">{name}</h2>
      <dl class="flex flex-col divide-y rounded-lg border">
        {#each rows as { action, on, buttons } (action)}
          <div class="flex items-center justify-between gap-4 px-4 py-2.5">
            <dt class="text-sm">{action}</dt>
            <dd class="flex shrink-0 items-center gap-1.5 text-sm">
              {#if on !== undefined}
                <span
                  class={buttons.length === 0 && live.shown.stick !== 0
                    ? "text-link"
                    : "text-muted-foreground"}>{on}</span
                >
              {/if}
              {#if buttons.length > 0}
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
              {/if}
            </dd>
          </div>
        {/each}
      </dl>
    </div>
  {/each}
</section>
