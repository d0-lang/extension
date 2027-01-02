<script lang="ts">
  import Play from "@lucide/svelte/icons/play"
  import VolumeX from "@lucide/svelte/icons/volume-x"
  import type { AudioPlayer } from "./audio.svelte"

  let {
    url,
    word,
    audio,
    byKey = false,
  }: {
    url: string
    /** What the recording says. */
    word: string
    audio: AudioPlayer
    /** Whether E plays it too. */
    byKey?: boolean
  } = $props()

  const going = $derived(audio.playing === url)
  const failed = $derived(audio.failed === url)
  const key = $derived(byKey ? " (E)" : "")
</script>

<button
  type="button"
  class="bg-muted text-foreground hover:bg-accent inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md disabled:cursor-default disabled:opacity-50"
  aria-label={going ? `Stop pronunciation of ${word}` : `Play pronunciation of ${word}`}
  title={failed ? "Could not play this audio" : going ? `Stop${key}` : `Play pronunciation of ${word}${key}`}
  disabled={failed}
  onclick={() => audio.play(url)}
>
  {#if failed}
    <VolumeX class="size-3.5" />
  {:else if going}
    <span class="dict-playing" aria-hidden="true"><span></span><span></span><span></span></span>
  {:else}
    <Play class="size-3.5" />
  {/if}
</button>
