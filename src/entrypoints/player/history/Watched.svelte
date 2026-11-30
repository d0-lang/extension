<script lang="ts">
  import XIcon from "@lucide/svelte/icons/x"
  import { onMount } from "svelte"
  import { Button } from "$lib/components/ui/button"
  import { formatTime } from "../watch/time"
  import { forgetWatched, getWatched, isFinished, type Watched } from "./watched"

  /** The videos played before, with where each was left. Opening one again picks up there. */
  let list = $state.raw<Array<Watched>>([])

  onMount(() => {
    void getWatched()
      .then((read) => {
        list = read
      })
      .catch(() => {})
  })

  const forget = (watched: Watched) => {
    list = list.filter((other) => other !== watched)
    void forgetWatched(watched).catch(() => {})
  }
</script>

{#if list.length > 0}
  <section class="flex w-full flex-col gap-2">
    <h2 class="text-muted-foreground text-sm font-medium">Previously watched</h2>
    <ul class="flex flex-col divide-y rounded-lg border">
      {#each list as watched (`${watched.name}:${watched.size}`)}
        <li class="flex items-center gap-4 py-1.5 pr-1.5 pl-4">
          <span class="min-w-0 flex-1 truncate text-sm" title={watched.name}>{watched.name}</span>
          <span class="text-muted-foreground shrink-0 text-xs tabular-nums">
            {isFinished(watched)
              ? "Finished"
              : `${formatTime(watched.position)} / ${formatTime(watched.duration)}`}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Forget {watched.name}"
            title="Forget"
            onclick={() => forget(watched)}
          >
            <XIcon />
          </Button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
