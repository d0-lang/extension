<script lang="ts">
  import { onDestroy, onMount } from "svelte"
  import { ContentScriptContext } from "wxt/utils/content-script-context"
  import { Button } from "$lib/components/ui/button"
  import type { Lookup } from "$lib/lookup"
  import type { SubtitleChoice } from "../open/choice.svelte"
  import { followPosition } from "../history/position"
  import ChooseFiles from "../open/ChooseFiles.svelte"
  import Controls from "./Controls.svelte"
  import { actionOf } from "./keys"
  import { PitchCorrection } from "./pitch"
  import { Previews } from "./previews.svelte"
  import { getSound, setSound } from "./sound"
  import { Speed, speedBy, speedLabel, SPEED_STEP } from "./speed.svelte"
  import { showFileSubtitles } from "./subtitles"
  import { formatTime } from "./time"
  import { shiftBy, shiftLabel, SHIFT_STEP_MS } from "./timing"

  /** A video filling the page, with clickable subtitles over it and the controls under them. */
  let {
    lookup,
    video,
    subtitles,
    onFiles,
  }: {
    lookup: Lookup
    /** `size` is the file's own, before any rewrap, so a file opened again is known. */
    video: { url: string; name: string; size: number }
    subtitles: SubtitleChoice
    onFiles: (files: Iterable<File>) => void
  } = $props()

  /** Ends with this player, so its keys and frames do not go on under the next one. */
  const ctx = new ContentScriptContext("player-video")
  onDestroy(() => ctx.abort())

  /** How far the arrow keys skip. */
  const SKIP_SECONDS = 5
  /** How much the up and down arrows change the volume. */
  const VOLUME_STEP = 0.05
  /** How long the pointer rests before the controls fade, while the video plays. */
  const IDLE_MS = 2500
  /** How long the note of a new timing or speed stays. */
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
  let openMenu = $state<"speed" | "subtitles">()
  // An open menu keeps the controls, so a new timing can be watched without moving the pointer.
  const controlsHidden = $derived(idle && openMenu === undefined)
  const speed = new Speed()
  let pitch: PitchCorrection | undefined
  let note = $state<string>()
  let noteTimer: ReturnType<typeof setTimeout> | undefined
  let failed = $state(false)
  /** Set once the stored volume is in, so the default it starts at is not saved over it. */
  let soundRead = false
  let idleTimer: ReturnType<typeof setTimeout> | undefined

  onMount(() => {
    const shown = showFileSubtitles(ctx, lookup.subtitleOptions, () => {
      const { track, shownTranslation: translation, off, shiftMs } = subtitles
      return track === undefined
        ? undefined
        : { player: box, video: element, track, translation, key: video.name, hidden: off, shiftMs }
    })
    lookup.useSubtitles(shown)
    shown.start()
    void getSound()
      .then((sound) => {
        volume = sound.volume
        muted = sound.muted
      })
      .catch(() => {})
      .finally(() => {
        soundRead = true
      })
    void speed.load()
  })

  $effect(() => {
    // The default too, which a new video starts at.
    element.defaultPlaybackRate = speed.value
    element.playbackRate = speed.value
    pitch ??= new PitchCorrection(element)
    void pitch.follow(speed.value)
  })
  onDestroy(() => pitch?.close())

  $effect(() => {
    document.title = `${video.name} · DaDict`
  })

  $effect(() => {
    // Read so a new video clears the last one's failure.
    void video.url
    failed = false
  })

  $effect(() => followPosition(element, video, (seconds) => say(`Resumed at ${formatTime(seconds)}`)))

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

  /** Shows `text` for a moment, for what a key did, as its menu may be closed. */
  const say = (text: string) => {
    note = text
    clearTimeout(noteTimer)
    noteTimer = setTimeout(() => {
      note = undefined
    }, NOTE_MS)
  }

  const changeSpeed = (by: number) => {
    speed.set(speedBy(speed.value, by))
    say(`Speed ${speedLabel(speed.value)}`)
  }

  /** Shifts the subtitles a step by key. */
  const nudge = (ms: number) => {
    if (subtitles.track === undefined || subtitles.off) {
      return
    }
    const next = shiftBy(subtitles.shiftMs, ms)
    subtitles.shiftMs = next
    say(`Subtitles ${shiftLabel(next)}`)
  }

  /** Shifts the translation a step against the subtitles by key. */
  const nudgeTranslation = (ms: number) => {
    if (subtitles.translation === undefined || subtitles.off) {
      return
    }
    const next = shiftBy(subtitles.translationShiftMs, ms)
    subtitles.translationShiftMs = next
    say(`Translation ${shiftLabel(next)}`)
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
      case "translationEarlier":
        nudgeTranslation(-SHIFT_STEP_MS)
        break
      case "translationLater":
        nudgeTranslation(SHIFT_STEP_MS)
        break
      case "slower":
        changeSpeed(-SPEED_STEP)
        break
      case "faster":
        changeSpeed(SPEED_STEP)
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
  onselectstart={(event) => {
    // A press on the video that moves would select the subtitles and controls. The popover's own text, in its shadow
    // root, still selects, as the event does not leave it.
    event.preventDefault()
  }}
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
    onratechange={() => {
      // The browser's own menu on the video changes the speed too.
      if (element.playbackRate !== speed.value) {
        speed.set(element.playbackRate)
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
    bind:openMenu
    speed={speed.value}
    bind:currentTime
    bind:volume
    bind:muted
    {paused}
    {duration}
    {fullscreen}
    {subtitles}
    hidden={controlsHidden}
    {previews}
    onToggle={toggle}
    onFullscreen={toggleFullscreen}
    {onFiles}
    onSpeed={(next) => speed.set(next)}
  />
</div>
