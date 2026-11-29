<script lang="ts">
  import CaptionsIcon from "@lucide/svelte/icons/captions"
  import CheckIcon from "@lucide/svelte/icons/check"
  import UploadIcon from "@lucide/svelte/icons/upload"
  import { languageName } from "$lib/languages"
  import ChooseFiles from "../open/ChooseFiles.svelte"
  import { languageInName } from "../open/language"
  import type { FileTrack } from "../open/subtitles"
  import { keepFocus } from "./keys"
  import TimingControl from "./TimingControl.svelte"

  /**
   * The subtitles button, named after the language showing, with a menu of the subtitle files, their timing and a way
   * to open another. It is drawn in the player, so it shows in fullscreen too.
   */
  let {
    open = $bindable(),
    track,
    subtitleFiles,
    off,
    shiftMs,
    onFiles,
    onPickSubtitles,
    onOff,
    onShift,
  }: {
    open: boolean
    track: FileTrack | undefined
    subtitleFiles: ReadonlyArray<File>
    /** Whether the subtitles are turned off. */
    off: boolean
    shiftMs: number
    onFiles: (files: Iterable<File>) => void
    onPickSubtitles: (file: File) => void
    onOff: () => void
    onShift: (ms: number) => void
  } = $props()

  let menu: HTMLDivElement | undefined = $state()

  const languageOf = (name: string): string | undefined =>
    name === track?.name ? track.lang || undefined : languageInName(name)

  const label = (lang: string | undefined): string =>
    lang === undefined ? "Language unknown" : languageName(lang)

  const item =
    "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/15"
</script>

<svelte:window
  onpointerdown={(event) => {
    if (open && menu !== undefined && !event.composedPath().includes(menu)) {
      open = false
    }
  }}
  onkeydown={(event) => {
    if (open && event.key === "Escape") {
      open = false
    }
  }}
/>

<ChooseFiles {onFiles} accept=".srt,.vtt,.ass,.ssa">
  {#snippet button(choose)}
    <div bind:this={menu} class="relative">
      <button
        type="button"
        class="flex h-9 max-w-56 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-white/15"
        aria-haspopup="menu"
        aria-expanded={open}
        onmousedown={keepFocus}
        onclick={() => {
          if (subtitleFiles.length === 0) {
            choose()
          } else {
            open = !open
          }
        }}
      >
        <CaptionsIcon class="size-5 shrink-0" />
        <span class="truncate">
          {#if off}
            Subtitles off
          {:else}
            {track === undefined ? "Add subtitles" : label(track.lang || undefined)}
          {/if}
        </span>
      </button>
      {#if open}
        <div
          role="menu"
          class="absolute right-0 bottom-full mb-2 flex w-72 flex-col rounded-lg bg-neutral-900/95 p-1 text-sm shadow-lg ring-1 ring-white/10"
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={off}
            class={item}
            onmousedown={keepFocus}
            onclick={() => {
              open = false
              onOff()
            }}
          >
            <CheckIcon class={["size-4 shrink-0", !off && "invisible"]} />
            <span class="font-medium">Off</span>
          </button>
          {#each subtitleFiles as file (file.name)}
            {@const showing = !off && file.name === track?.name}
            <button
              type="button"
              role="menuitemradio"
              aria-checked={showing}
              class={item}
              title={file.name}
              onmousedown={keepFocus}
              onclick={() => {
                open = false
                onPickSubtitles(file)
              }}
            >
              <CheckIcon class={["size-4 shrink-0", !showing && "invisible"]} />
              <span class="flex min-w-0 flex-col">
                <span class="font-medium">{label(languageOf(file.name))}</span>
                <span class="truncate text-xs opacity-60">{file.name}</span>
              </span>
            </button>
          {/each}
          <div class="my-1 h-px bg-white/10"></div>
          {#if track !== undefined && !off}
            <TimingControl {shiftMs} {onShift} />
            <div class="my-1 h-px bg-white/10"></div>
          {/if}
          <button
            type="button"
            role="menuitem"
            class={item}
            onmousedown={keepFocus}
            onclick={() => {
              open = false
              choose()
            }}
          >
            <UploadIcon class="size-4 shrink-0" />
            Open subtitle file…
          </button>
        </div>
      {/if}
    </div>
  {/snippet}
</ChooseFiles>
