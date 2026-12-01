<script lang="ts">
  import CaptionsIcon from "@lucide/svelte/icons/captions"
  import CheckIcon from "@lucide/svelte/icons/check"
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right"
  import LanguagesIcon from "@lucide/svelte/icons/languages"
  import UploadIcon from "@lucide/svelte/icons/upload"
  import { languageName } from "$lib/languages"
  import type { SubtitleChoice } from "../open/choice.svelte"
  import ChooseFiles from "../open/ChooseFiles.svelte"
  import FileRow from "./FileRow.svelte"
  import { keepFocus } from "./keys"
  import LanguageList from "./LanguageList.svelte"
  import { ITEM } from "./menu"
  import TimingControl from "./TimingControl.svelte"
  import TranslationList from "./TranslationList.svelte"

  /**
   * The subtitles button, named after the language showing, with a menu of the subtitle files, their timing, a
   * translation to show with them and a way to open another. It is drawn in the player, so it shows in fullscreen too, as do the menus inside it.
   */
  let {
    open = $bindable(),
    subtitles,
    onFiles,
  }: {
    open: boolean
    subtitles: SubtitleChoice
    onFiles: (files: Iterable<File>) => void
  } = $props()

  let menu: HTMLDivElement | undefined = $state()
  let trigger: HTMLButtonElement | undefined = $state()
  /** The file whose actions are open. */
  let actionsFor = $state.raw<File>()
  /** The file whose language is being chosen, with the list in the menu's place. */
  let languageFor = $state.raw<File>()
  /** Whether the list of translations is in the menu's place. */
  let translating = $state(false)

  $effect(() => {
    if (!open) {
      actionsFor = undefined
      languageFor = undefined
      translating = false
    }
  })

  const label = (lang: string | undefined): string =>
    lang === undefined || lang === "" ? "Language unknown" : languageName(lang)
</script>

<svelte:window
  onpointerdown={(event) => {
    if (!open || menu === undefined) {
      return
    }
    const path = event.composedPath()
    if (!path.includes(menu)) {
      open = false
    } else if (!path.some((at) => at instanceof Element && at.hasAttribute("data-file-actions"))) {
      actionsFor = undefined
    }
  }}
  onkeydown={(event) => {
    if (!open || event.key !== "Escape") {
      return
    }
    // One step back at a time.
    if (actionsFor !== undefined) {
      actionsFor = undefined
    } else if (languageFor !== undefined) {
      languageFor = undefined
    } else if (translating) {
      translating = false
    } else {
      // Focus in the panel would be lost with it.
      if (menu?.contains(document.activeElement)) {
        trigger?.focus()
      }
      open = false
    }
  }}
/>

<ChooseFiles {onFiles} accept=".srt,.vtt,.ass,.ssa">
  {#snippet button(choose)}
    <!-- On a phone the panel goes by the bar's edge, as from the button it would reach past the screen's. -->
    <div bind:this={menu} class="relative max-sm:static">
      <button
        bind:this={trigger}
        type="button"
        class="flex h-9 max-w-56 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-white/15"
        aria-haspopup="menu"
        aria-expanded={open}
        onmousedown={keepFocus}
        onclick={() => {
          if (subtitles.files.length === 0) {
            choose()
          } else {
            open = !open
          }
        }}
      >
        <CaptionsIcon class="size-5 shrink-0" />
        <!-- The icon alone on a phone, which has no room for the name. -->
        <span class="truncate max-sm:sr-only">
          {#if subtitles.off}
            Subtitles off
          {:else if subtitles.track === undefined}
            Add subtitles
          {:else}
            {label(subtitles.track.lang)}
          {/if}
        </span>
      </button>
      {#if open}
        <!-- No taller than the room above the controls, since each file opened adds a row. -->
        <div
          role="menu"
          class="absolute right-0 bottom-full mb-2 flex max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-1rem)] flex-col overflow-y-auto *:shrink-0 rounded-lg max-sm:right-2 bg-neutral-900/95 p-1 text-sm shadow-lg ring-1 ring-white/10"
        >
          {#if translating}
            <TranslationList
              {subtitles}
              {label}
              onBack={() => {
                translating = false
              }}
              onClose={() => {
                open = false
              }}
            />
          {:else if languageFor !== undefined}
            {@const file = languageFor}
            <LanguageList
              name={file.name}
              chosen={subtitles.chosenLanguage(file)}
              onChoose={(lang) => {
                // Before the list closes, after which `file` reads as nothing.
                void subtitles.setLanguage(file, lang)
                languageFor = undefined
              }}
              onBack={() => {
                languageFor = undefined
              }}
            />
          {:else}
            <button
              type="button"
              role="menuitemradio"
              aria-checked={subtitles.off}
              class={ITEM}
              onmousedown={keepFocus}
              onclick={() => {
                open = false
                subtitles.turnOff()
              }}
            >
              <CheckIcon class={["size-4 shrink-0", !subtitles.off && "invisible"]} />
              <span class="font-medium">Off</span>
            </button>
            {#each subtitles.files as file (file.name)}
              <FileRow
                name={file.name}
                language={label(subtitles.languageOf(file))}
                showing={!subtitles.off && file === subtitles.track?.file}
                actions={file === actionsFor}
                onPick={() => {
                  open = false
                  void subtitles.pick(file)
                }}
                onActions={(wanted) => {
                  actionsFor = wanted ? file : undefined
                }}
                onLanguage={() => {
                  actionsFor = undefined
                  languageFor = file
                }}
                onRemove={() => {
                  actionsFor = undefined
                  subtitles.remove(file)
                  if (subtitles.files.length === 0) {
                    open = false
                  }
                }}
              />
            {/each}
            <div class="my-1 h-px bg-white/10"></div>
            {#if subtitles.track !== undefined && !subtitles.off}
              <TimingControl
                shiftMs={subtitles.shiftMs}
                onShift={(ms) => {
                  subtitles.shiftMs = ms
                }}
              />
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                class={ITEM}
                onmousedown={keepFocus}
                onclick={() => {
                  translating = true
                }}
              >
                <LanguagesIcon class="size-4 shrink-0" />
                <span class="flex-1 font-medium">Translation</span>
                <span class="truncate opacity-60">
                  {subtitles.translation === undefined ? "Off" : label(subtitles.translation.lang)}
                </span>
                <ChevronRightIcon class="size-4 shrink-0 opacity-60" />
              </button>
              <div class="my-1 h-px bg-white/10"></div>
            {/if}
            <button
              type="button"
              role="menuitem"
              class={ITEM}
              onmousedown={keepFocus}
              onclick={() => {
                open = false
                choose()
              }}
            >
              <UploadIcon class="size-4 shrink-0" />
              Open subtitle file…
            </button>
          {/if}
        </div>
      {/if}
    </div>
  {/snippet}
</ChooseFiles>
