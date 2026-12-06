<script lang="ts">
  import { onMount } from "svelte"
  import CaptionsIcon from "@lucide/svelte/icons/captions"
  import PaletteIcon from "@lucide/svelte/icons/palette"
  import { Button } from "$lib/components/ui/button"
  import Keycap from "$lib/components/Keycap.svelte"
  import SectionTitle from "../../layout/SectionTitle.svelte"
  import AltDGuide from "../hotkeys/AltDGuide.svelte"
  import ServerDialog from "../servers/components/ServerDialog.svelte"
  import { ServerSetup } from "../servers/ServerSetup.svelte"
  import PopoverSketch from "./PopoverSketch.svelte"
  import type { StartProgress, StepId } from "./progress.svelte"
  import SettingsTile from "./SettingsTile.svelte"
  import Step from "./Step.svelte"
  import SubtitleSketch from "./SubtitleSketch.svelte"
  import TryIt from "./TryIt.svelte"

  /**
   * The first-run list: add a server, try a sample lookup here, free up Alt + D where the browser keeps it, look up a
   * word on a real page, then see Appearance and Subtitles.
   */
  let { progress }: { progress: StartProgress } = $props()

  const servers = new ServerSetup()
  onMount(() => {
    void servers.load()
    return servers.watch()
  })

  /** A phone, which looks words up with a long press and the Look up button, as it has no Alt to hold. */
  const touch = matchMedia("(hover: none) and (pointer: coarse)").matches
  /** Set by the first sample lookup. The step stays open until Next, so the sample can be tried for a while. */
  let triedHere = $state(false)

  const done = $derived(progress.steps.map((step) => step.done || (step.id === "tried" && triedHere)))
  const total = $derived(progress.steps.length)
  /** What the bar shows and reads out, counting a sample lookup before Next. */
  const doneCount = $derived(done.filter(Boolean).length)
  /**
   * The first step not moved past. The sample step is moved past with Next and the popover's with Done, so both its
   * sections can be seen first. The others are moved past by doing them.
   */
  const current = $derived(progress.steps.findIndex((step) => !step.done))
  const finished = $derived(progress.steps.every((step) => step.done))

  const indexOf = (id: StepId) => progress.steps.findIndex((step) => step.id === id)
  const isDone = (id: StepId) => done[indexOf(id)] === true
  const isCurrent = (id: StepId) => current === indexOf(id)

  const COUNT_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six"]

  /** Out of the list, to the servers, which a phone shows as the list of sections. */
  const leave = async () => {
    await progress.close()
    location.hash = "#servers"
  }
</script>

<section class="flex max-w-2xl flex-col gap-6">
  <SectionTitle title="Get started">
    {#if !finished}
      <Button variant="ghost" size="sm" class="text-muted-foreground" onclick={() => void leave()}
        >Skip</Button
      >
    {/if}
  </SectionTitle>
  <div class="flex flex-col gap-3">
    <p class="text-muted-foreground text-sm">
      {COUNT_WORDS[total] ?? total} steps. Each ticks itself off when you do it.
    </p>
    <div
      class="bg-muted h-1 overflow-hidden rounded-full"
      role="progressbar"
      aria-valuenow={doneCount}
      aria-valuemax={total}
    >
      <div
        class="bg-primary h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.3,1.3,0.5,1)] motion-reduce:transition-none"
        style:width="{(doneCount / total) * 100}%"
      ></div>
    </div>
  </div>

  <ol class="flex flex-col gap-1">
    <Step title="Add a dictionary server" done={isDone("server")} current={isCurrent("server")}>
      <p class="text-muted-foreground text-sm">
        Pick a server and the languages it should answer. DaDict public is there to start with, or use your
        own.
      </p>
      <Button class="self-start" onclick={servers.openAdd}>Add a server</Button>
    </Step>
    <Step title="Try it here" done={isDone("tried")} current={isCurrent("tried")}>
      <p class="text-muted-foreground text-sm">
        {#if touch}
          Long-press a word, then tap <span class="text-foreground">Look up</span> under it.
        {:else}
          Hold <Keycap>Alt</Keycap> and point at a word.
        {/if}
      </p>
      <TryIt looked={() => (triedHere = true)} />
      <div class="flex min-h-8 items-center gap-3">
        {#if triedHere}
          <Button class="animate-in fade-in slide-in-from-bottom-1" onclick={() => void progress.tried()}
            >Next</Button
          >
        {:else}
          <p class="text-muted-foreground text-xs">
            Sample answers, so this works whatever languages you picked.
          </p>
        {/if}
      </div>
    </Step>
    {#if indexOf("altD") !== -1}
      <Step title="Free up Alt + D in Zen" done={isDone("altD")} current={isCurrent("altD")}>
        <AltDGuide />
        <Button class="self-start" onclick={() => void progress.fixedAltD()}>Done</Button>
      </Step>
    {/if}
    <Step title="Look up a word on a real page" done={isDone("lookedUp")} current={isCurrent("lookedUp")}>
      <p class="text-muted-foreground text-sm">
        Open any page in a language you added and do the same. This ticks itself off on your first lookup.
      </p>
    </Step>
    <Step title="Customize" done={isDone("customized")} current={isCurrent("customized")}>
      <div class="grid gap-2 @min-[28rem]:grid-cols-2">
        <SettingsTile href="#appearance" label="Appearance" icon={PaletteIcon}>
          <PopoverSketch />
        </SettingsTile>
        <SettingsTile href="#subtitles" label="Subtitles" icon={CaptionsIcon}>
          <SubtitleSketch />
        </SettingsTile>
      </div>
      <Button class="self-start" onclick={() => void progress.customized()}>Done</Button>
    </Step>
  </ol>

  {#if finished}
    <div
      class="bg-link/10 animate-in fade-in slide-in-from-bottom-2 flex flex-wrap items-center justify-between gap-3 rounded-lg p-4"
    >
      <p class="text-sm">
        <span class="font-medium">You're set.</span>
        <span class="text-muted-foreground">Shortcuts and everything else are in the other sections.</span>
      </p>
      <Button onclick={() => void leave()}>Close</Button>
    </div>
  {/if}

  <p class="text-muted-foreground text-sm">
    Also worth a try: <a href="#anki" class="text-foreground underline underline-offset-2"
      >keep words for Anki</a
    >
    with <Keycap>Q</Keycap>.
  </p>
</section>

{#if servers.dialogState !== "closed"}
  <ServerDialog setup={servers} />
{/if}
