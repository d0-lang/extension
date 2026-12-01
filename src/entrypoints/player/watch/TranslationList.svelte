<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check"
  import ChevronLeftIcon from "@lucide/svelte/icons/chevron-left"
  import UploadIcon from "@lucide/svelte/icons/upload"
  import type { SubtitleChoice } from "../open/choice.svelte"
  import ChooseFiles from "../open/ChooseFiles.svelte"
  import { keepFocus } from "./keys"
  import { ITEM } from "./menu"
  import TimingControl from "./TimingControl.svelte"

  /**
   * The menu's list of files to show as a translation, at the other edge of the video, its timing against the
   * subtitles, and a way to open another.
   */
  let {
    subtitles,
    label,
    onBack,
    onClose,
  }: {
    subtitles: SubtitleChoice
    /** What a file's language is called in the menu. */
    label: (lang: string | undefined) => string
    onBack: () => void
    onClose: () => void
  } = $props()

  const showing = $derived(subtitles.translation?.file)
  /** Every file but the one the subtitles show. */
  const others = $derived(subtitles.files.filter((file) => file !== subtitles.track?.file))
</script>

<button type="button" role="menuitem" class={ITEM} onmousedown={keepFocus} onclick={onBack}>
  <ChevronLeftIcon class="size-4 shrink-0" />
  <span class="flex min-w-0 flex-col">
    <span class="font-medium">Translation</span>
    <span class="text-xs opacity-60">Shown at the other edge of the video</span>
  </span>
</button>
<div class="my-1 h-px bg-white/10"></div>
<button
  type="button"
  role="menuitemradio"
  aria-checked={showing === undefined}
  class={ITEM}
  onmousedown={keepFocus}
  onclick={() => {
    void subtitles.pickTranslation(undefined)
    onClose()
  }}
>
  <CheckIcon class={["size-4 shrink-0", showing !== undefined && "invisible"]} />
  <span class="font-medium">Off</span>
</button>
{#each others as file (file.name)}
  <button
    type="button"
    role="menuitemradio"
    aria-checked={file === showing}
    class={ITEM}
    title={file.name}
    onmousedown={keepFocus}
    onclick={() => {
      void subtitles.pickTranslation(file)
      onClose()
    }}
  >
    <CheckIcon class={["size-4 shrink-0", file !== showing && "invisible"]} />
    <span class="flex min-w-0 flex-col">
      <span class="font-medium">{label(subtitles.languageOf(file))}</span>
      <span class="truncate text-xs opacity-60">{file.name}</span>
    </span>
  </button>
{/each}
<div class="my-1 h-px bg-white/10"></div>
{#if showing !== undefined}
  <TimingControl
    translation
    shiftMs={subtitles.translationShiftMs}
    onShift={(ms) => {
      subtitles.translationShiftMs = ms
    }}
  />
  <div class="my-1 h-px bg-white/10"></div>
{/if}
<!-- The menu stays open until a file is picked, as closing it would take the file input with it. -->
<ChooseFiles
  accept=".srt,.vtt,.ass,.ssa"
  onFiles={(files) => {
    void subtitles.addTranslation([...files])
    onClose()
  }}
>
  {#snippet button(choose)}
    <button type="button" role="menuitem" class={ITEM} onmousedown={keepFocus} onclick={choose}>
      <UploadIcon class="size-4 shrink-0" />
      Open translation file…
    </button>
  {/snippet}
</ChooseFiles>
