<script lang="ts">
  import MaximizeIcon from "@lucide/svelte/icons/maximize"
  import MinimizeIcon from "@lucide/svelte/icons/minimize"
  import PauseIcon from "@lucide/svelte/icons/pause"
  import PlayIcon from "@lucide/svelte/icons/play"
  import Volume2Icon from "@lucide/svelte/icons/volume-2"
  import VolumeXIcon from "@lucide/svelte/icons/volume-x"
  import type { SubtitleChoice } from "../open/choice.svelte"
  import SpeedMenu from "./SpeedMenu.svelte"
  import SubtitleMenu from "./SubtitleMenu.svelte"
  import type { Previews } from "./previews.svelte"
  import SeekPreview from "./SeekPreview.svelte"
  import Slider from "./Slider.svelte"
  import { formatTime } from "./time"
  import { keepFocus } from "./keys"

  /** The bar under the video: playing, seeking, sound, speed, subtitles and fullscreen. */
  let {
    currentTime = $bindable(),
    volume = $bindable(),
    muted = $bindable(),
    openMenu = $bindable(),
    speed,
    paused,
    duration,
    fullscreen,
    previews,
    subtitles,
    hidden,
    onToggle,
    onFullscreen,
    onFiles,
    onSpeed,
  }: {
    currentTime: number
    volume: number
    muted: boolean
    /** Which of the bar's menus is open. */
    openMenu: "speed" | "subtitles" | undefined
    speed: number
    paused: boolean
    duration: number
    fullscreen: boolean
    subtitles: SubtitleChoice
    /** Faded out while the video plays and the pointer rests. */
    hidden: boolean
    previews: Previews | undefined
    onToggle: () => void
    onFullscreen: () => void
    onFiles: (files: Iterable<File>) => void
    onSpeed: (speed: number) => void
  } = $props()

  /** Closing a menu leaves another that opened in its place. */
  const setOpen = (menu: "speed" | "subtitles", open: boolean) => {
    if (open) {
      openMenu = menu
    } else if (openMenu === menu) {
      openMenu = undefined
    }
  }

  const button =
    "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-white/15"
</script>

<div
  class="pointer-events-none absolute inset-x-0 bottom-0 z-50 bg-linear-to-t from-black/80 to-transparent pt-10 text-white transition-opacity duration-300"
  class:opacity-0={hidden}
>
  <!-- Only the controls take the pointer. The shade above them is over the subtitles' lower half. -->
  <div data-controls class="relative flex flex-col gap-1 px-4 pb-3" class:pointer-events-auto={!hidden}>
    <SeekPreview {duration} {previews}>
      <Slider
        bind:value={currentTime}
        max={Number.isFinite(duration) ? duration : 0}
        step="any"
        label="Seek"
        class="w-full"
      />
    </SeekPreview>
    <div class="flex items-center gap-1">
      <button
        type="button"
        class={button}
        aria-label={paused ? "Play" : "Pause"}
        onmousedown={keepFocus}
        onclick={onToggle}
      >
        {#if paused}<PlayIcon class="size-5" />{:else}<PauseIcon class="size-5" />{/if}
      </button>
      <button
        type="button"
        class={button}
        aria-label={muted ? "Unmute" : "Mute"}
        onmousedown={keepFocus}
        onclick={() => {
          muted = !muted
        }}
      >
        {#if muted || volume === 0}<VolumeXIcon class="size-5" />{:else}<Volume2Icon class="size-5" />{/if}
      </button>
      <!-- A phone has no room for it, and has volume keys. -->
      <Slider
        bind:value={volume}
        max={1}
        step={0.05}
        label="Volume"
        filled={muted ? 0 : volume}
        class="w-20 max-sm:hidden"
      />
      <span class="ml-2 text-sm tabular-nums">{formatTime(currentTime)} / {formatTime(duration)}</span>
      <div class="flex-1"></div>
      <SpeedMenu bind:open={() => openMenu === "speed", (open) => setOpen("speed", open)} {speed} {onSpeed} />
      <SubtitleMenu
        bind:open={() => openMenu === "subtitles", (open) => setOpen("subtitles", open)}
        {subtitles}
        {onFiles}
      />
      <button
        type="button"
        class={button}
        aria-label={fullscreen ? "Leave fullscreen" : "Fullscreen"}
        onmousedown={keepFocus}
        onclick={onFullscreen}
      >
        {#if fullscreen}<MinimizeIcon class="size-5" />{:else}<MaximizeIcon class="size-5" />{/if}
      </button>
    </div>
  </div>
</div>
