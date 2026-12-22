<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { KbdGroup } from "$lib/components/ui/kbd"
  import SectionTitle from "../../layout/SectionTitle.svelte"
  import ZenAltD from "./ZenAltD.svelte"

  /** Hidden until the guide above the list is known, so the list does not move down. */
  let loaded = $state(false)

  /**
   * Each of `keys` is one direction, like W for up and S for down.
   * `hold` keys are held down, and `text` is said in words instead of keys.
   */
  type Hotkey = {
    action: string
    keys?: Array<string>
    hold?: boolean
    text?: string
  }

  const groups: Array<{ name: string; hotkeys: Array<Hotkey> }> = [
    {
      name: "Look up",
      hotkeys: [
        { action: "Look up the word under the cursor", keys: ["Alt"], hold: true },
        { action: "Look up a selected word or phrase", text: "Right-click, Look up" },
      ],
    },
    {
      name: "In subtitles",
      hotkeys: [
        { action: "Look up a word", text: "Click" },
        { action: "Copy a word, its line, or a prompt to explain it", text: "Right-click" },
        { action: "Move the subtitles", text: "Drag" },
      ],
    },
    {
      name: "In subtitles, on YouTube and in video files",
      hotkeys: [
        { action: "Go to the line before or after", keys: ["A", "D"] },
        { action: "Play the line again", keys: ["S"] },
        { action: "Pick a word, then look it up", keys: ["W"] },
        { action: "Move to the word before or after, with one picked", keys: ["A", "D"] },
        { action: "Go back to the word, then to the video", keys: ["Esc"] },
      ],
    },
    {
      name: "In the popover",
      hotkeys: [
        { action: "Scroll the popover", keys: ["W", "S"] },
        { action: "Move between the parts of a word", keys: ["A", "D"] },
        { action: "Use the previous or next language at the bottom", keys: ["Z", "C"] },
        { action: "Play the pronunciation", keys: ["E"] },
        { action: "Keep the word for Anki, when Anki is on", keys: ["Q"] },
        { action: "Report a problem with the word", keys: ["B"] },
        { action: "Close the popover", keys: ["Esc"] },
      ],
    },
    {
      name: "With a gamepad, on YouTube and in video files",
      hotkeys: [
        { action: "Pick a word and move between words", keys: ["◀", "▶"] },
        { action: "Go to the line before or after", keys: ["▲", "▼"] },
        { action: "Look up the word, or play and pause", keys: ["A"] },
        { action: "Go back to the word, then to the video", keys: ["B"] },
        { action: "Play and pause, from anywhere", keys: ["Start"] },
        { action: "Play the pronunciation", keys: ["X"] },
        { action: "Keep the word for Anki, when Anki is on", keys: ["Y"] },
        { action: "Skip 5 seconds back or forward", keys: ["LB", "RB"] },
        { action: "Scroll the popover", text: "Right stick" },
      ],
    },
  ]
</script>

<section class={["flex max-w-2xl flex-col gap-5", !loaded && "invisible"]}>
  <SectionTitle title="Hotkeys" />
  <ZenAltD bind:loaded />
  {#each groups as group (group.name)}
    <div class="flex flex-col gap-2">
      <h2 class="text-muted-foreground text-sm font-medium">{group.name}</h2>
      <dl class="flex flex-col divide-y rounded-lg border">
        {#each group.hotkeys as hotkey (hotkey.action)}
          <div class="flex items-center justify-between gap-4 px-4 py-2.5">
            <dt class="text-sm">{hotkey.action}</dt>
            <dd class="text-muted-foreground shrink-0 text-sm">
              {#if hotkey.text !== undefined}
                {hotkey.text}
              {:else}
                {#if hotkey.hold}<span class="mr-1">Hold</span>{/if}
                <KbdGroup>
                  {#each hotkey.keys ?? [] as key, index (key)}
                    {#if index > 0}
                      <span class="text-xs">/</span>
                    {/if}
                    <Keycap>{key}</Keycap>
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
