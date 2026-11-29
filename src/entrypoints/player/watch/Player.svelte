<script lang="ts">
  import { onMount } from "svelte"
  import type { ContentScriptContext } from "wxt/utils/content-script-context"
  import { Button } from "$lib/components/ui/button"
  import type { Lookup } from "$lib/lookup"
  import type { FileTrack } from "../open/subtitles"
  import ChooseFiles from "../open/ChooseFiles.svelte"
  import Controls from "./Controls.svelte"
  import { actionOf } from "./keys"
  import { Previews } from "./previews.svelte"
  import { getSound, setSound } from "./sound"
  import { showFileSubtitles } from "./subtitles"
  import { shiftBy, shiftLabel, SHIFT_STEP_MS } from "./timing"

  /** A video filling the page, with clickable subtitles over it and the controls under them. */
  let {
    ctx,
    lookup,
    video,
    track,
    subtitleFiles,
    subtitlesOff,
    shiftMs,
    onFiles,
    onPickSubtitles,
    onSubtitlesOff,
    onShift,
  }: {
    ctx: ContentScriptContext
    lookup: Lookup
    video: { url: string; name: string }
    track: FileTrack | undefined
    subtitleFiles: ReadonlyArray<File>
    subtitlesOff: boolean
    /** How much later the subtitles show than their file says. */
    shiftMs: number
    onFiles: (files: Iterable<File>) => void
    onPickSubtitles: (file: File) => void
    onSubtitlesOff: () => void
    onShift: (ms: number) => void
  } = $props()

  /** How far the arrow keys skip. */
  const SKIP_SECONDS = 5
  /** How much the up and down arrows change the volume. */
  const VOLUME_STEP = 0.05
  /** How long the pointer rests before the controls fade, while the video plays. */
  const IDLE_MS = 2500
  /** How long the note of a new timing stays. */
  const NOTE_MS = 1500

  let box: HTMLDivElement
  let element: HTMLVideoElement
  let paused = $state(true)
  let currentTime = $state(0)
  let duration = $state(0)
  let volume = $state(1)
  let muted = $state(false)
  let fullscreen = $state(false)
  let idle = $state(false)
  let menuOpen = $state(false)
  // An open menu keeps the controls, so a new timing can be watched without moving the pointer.
  const controlsHidden = $derived(idle && !menuOpen)
  let note = $state<string>()
  let noteTimer: ReturnType<typeof setTimeout> | undefined
  let failed = $state(false)
  /** Set once the stored volume is in, so the default it starts at is not saved over it. */
  let soundRead = false
  let idleTimer: ReturnType<typeof setTimeout> | undefined

  onMount(() => {
    const subtitles = showFileSubtitles(ctx, lookup.subtitleOptions, () =>
      track === undefined
        ? undefined
        : { player: box, video: element, track, key: video.name, hidden: subtitlesOff, shiftMs },
    )
    lookup.useSubtitles(subtitles)
    subtitles.start()
    void getSound()
      .then((sound) => {
        volume = sound.volume
        muted = sound.muted
      })
      .catch(() => {})
      .finally(() => {
        soundRead = true
      })
  })

  $effect(() => {
    document.title = `${video.name} · DaDict`
  })

  $effect(() => {
    // Read so a new video clears the last one's failure.
    void video.url
    failed = false
  })

  let previews = $state<Previews>()
  $effect(() => {
    const made = new Previews(video.url)
    previews = made
    return () => made.stop()
  })

  const wake = () => {
    idle = false
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      idle = !paused
    }, IDLE_MS)
  }

  const toggle = () => {
    if (element.paused) {
      void element.play().catch(() => {})
    } else {
      element.pause()
    }
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement === box) {
      void document.exitFullscreen()
    } else {
      void box.requestFullscreen()
    }
  }

  /** Shifts the subtitles a step by key, and says where they are now, as the menu may be closed. */
  const nudge = (ms: number) => {
    if (track === undefined || subtitlesOff) {
      return
    }
    const next = shiftBy(shiftMs, ms)
    onShift(next)
    note = `Subtitles ${shiftLabel(next)}`
    clearTimeout(noteTimer)
    noteTimer = setTimeout(() => {
      note = undefined
    }, NOTE_MS)
  }

  const onKey = (event: KeyboardEvent) => {
    const action = actionOf(event)
    if (action === undefined) {
      return
    }
    event.preventDefault()
    wake()
    switch (action) {
      case "toggle":
        toggle()
        break
      case "back":
        element.currentTime = Math.max(0, element.currentTime - SKIP_SECONDS)
        break
      case "forward":
        element.currentTime = Math.min(element.duration, element.currentTime + SKIP_SECONDS)
        break
      case "louder":
        volume = Math.min(1, volume + VOLUME_STEP)
        muted = false
        break
      case "quieter":
        volume = Math.max(0, volume - VOLUME_STEP)
        break
      case "fullscreen":
        toggleFullscreen()
        break
      case "mute":
        muted = !muted
        break
      case "earlier":
        nudge(-SHIFT_STEP_MS)
        break
      case "later":
        nudge(SHIFT_STEP_MS)
        break
    }
  }
</script>

<svelte:window onkeydown={onKey} />
<svelte:document
  onfullscreenchange={() => {
    fullscreen = document.fullscreenElement === box
  }}
/>

<div
  bind:this={box}
  class="relative h-dvh w-full overflow-hidden bg-black"
  class:cursor-none={controlsHidden}
  onpointermove={wake}
  role="presentation"
>
  <!-- svelte-ignore a11y_media_has_caption: the subtitles are drawn over it from the chosen file. -->
  <video
    bind:this={element}
    src={video.url}
    class="size-full object-contain"
    autoplay
    bind:paused
    bind:currentTime
    bind:duration
    bind:volume
    bind:muted
    onclick={toggle}
    onplay={wake}
    onpause={() => {
      idle = false
    }}
    onvolumechange={() => {
      if (soundRead) {
        void setSound({ volume: element.volume, muted: element.muted }).catch(() => {})
      }
    }}
    onerror={() => {
      failed = true
    }}
  ></video>
  {#if failed}
    <div class="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
      <p>This browser cannot play {video.name}. MP4 and WebM files play everywhere.</p>
      <ChooseFiles {onFiles}>
        {#snippet button(choose)}
          <Button variant="secondary" onclick={choose}>Choose another file</Button>
        {/snippet}
      </ChooseFiles>
    </div>
  {/if}
  {#if note !== undefined}
    <p
      class="pointer-events-none absolute top-16 left-1/2 z-50 -translate-x-1/2 rounded-md bg-neutral-900/95 px-4 py-2 text-sm whitespace-nowrap text-white ring-1 ring-white/10"
      role="status"
    >
      {note}
    </p>
  {/if}
  <Controls
    bind:menuOpen
    bind:currentTime
    bind:volume
    bind:muted
    {paused}
    {duration}
    {fullscreen}
    {track}
    {subtitleFiles}
    {subtitlesOff}
    {shiftMs}
    hidden={controlsHidden}
    {previews}
    onToggle={toggle}
    onFullscreen={toggleFullscreen}
    {onFiles}
    {onPickSubtitles}
    {onSubtitlesOff}
    {onShift}
  />
</div>
