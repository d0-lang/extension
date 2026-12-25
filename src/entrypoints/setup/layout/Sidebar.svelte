<script lang="ts">
  import { onMount, type Component } from "svelte"
  import BugIcon from "@lucide/svelte/icons/bug"
  import CaptionsIcon from "@lucide/svelte/icons/captions"
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right"
  import Gamepad2Icon from "@lucide/svelte/icons/gamepad-2"
  import KeyboardIcon from "@lucide/svelte/icons/keyboard"
  import PaletteIcon from "@lucide/svelte/icons/palette"
  import PlugIcon from "@lucide/svelte/icons/plug"
  import ServerIcon from "@lucide/svelte/icons/server"
  import SparklesIcon from "@lucide/svelte/icons/sparkles"
  import TextQuoteIcon from "@lucide/svelte/icons/text-quote"
  import Deck from "$lib/components/Deck.svelte"
  import { reportPagePath } from "$lib/report-page"
  import { cn } from "$lib/utils"
  import { blockedNote, serversNote, startNote, type Note } from "./notes"
  import { sectionGroups, type SectionId } from "./sections"
  import { Summary } from "./summary.svelte"

  /**
   * The sections, grouped. From `md` up it is the sidebar beside the open section, which `active` marks.
   * Below that it is a screen of its own, the one a phone opens on.
   */
  let {
    active,
    start,
    class: className,
  }: {
    active: SectionId
    /** Get started's steps done, while it shows. Unset hides it. */
    start?: { done: number; total: number }
    class?: string
  } = $props()

  /** Anki's is the deck its keep button shows. */
  const icons: Record<SectionId, Component<{ class?: string }>> = {
    start: SparklesIcon,
    servers: ServerIcon,
    integrations: PlugIcon,
    sentences: TextQuoteIcon,
    appearance: PaletteIcon,
    subtitles: CaptionsIcon,
    hotkeys: KeyboardIcon,
    gamepad: Gamepad2Icon,
    anki: Deck,
  }

  const groups = $derived(sectionGroups(start === undefined ? ["start"] : []))
  const version = browser.runtime.getManifest().version
  const summary = new Summary()

  /** The line under a section's name, where it has one. None until the counts load, so "Add one to start" does not flash. */
  const notes = $derived<Partial<Record<SectionId, Note>>>(
    summary.loaded
      ? {
          servers: serversNote(summary.servers, summary.issues),
          sentences: blockedNote(summary.blocked),
          start: start === undefined ? undefined : startNote(start.done, start.total),
        }
      : {},
  )

  onMount(() => {
    void summary.load()
    return summary.watch()
  })
</script>

<nav
  class={cn("flex flex-col gap-5 px-4 py-5 md:gap-3 md:border-r md:bg-sidebar md:px-2.5 md:py-4", className)}
  aria-label="Settings"
>
  <h1 class="px-1 text-2xl font-semibold tracking-tight md:hidden">Settings</h1>
  {#each groups as { group, sections } (group)}
    <div class="flex flex-col gap-1.5 md:gap-px">
      <p class="text-muted-foreground px-1 text-xs font-medium md:px-2 md:pb-0.5">{group}</p>
      <ul
        class="divide-y overflow-hidden rounded-xl border md:flex md:flex-col md:gap-0.5 md:divide-y-0 md:overflow-visible md:rounded-none md:border-0"
      >
        {#each sections as section (section.id)}
          {@const Icon = icons[section.id]}
          {@const note = notes[section.id]}
          {@const current = active === section.id}
          <li>
            <a
              href="#{section.id}"
              aria-current={current ? "page" : undefined}
              class={[
                "focus-visible:ring-ring flex min-h-14 items-center gap-3 px-3 py-2 outline-none focus-visible:ring-2 md:min-h-9 md:gap-2.5 md:rounded-md md:px-2 md:py-1",
                current ? "md:bg-accent" : "md:hover:bg-accent/60",
              ]}
            >
              <span
                class={[
                  "bg-muted relative flex size-8 shrink-0 items-center justify-center rounded-lg [--deck-fill:var(--muted)] md:size-6.5 md:rounded-md md:border md:bg-background md:[--deck-fill:var(--background)]",
                  current ? "md:text-foreground" : "md:text-muted-foreground",
                ]}
              >
                <Icon class="size-4 md:size-3.5" />
                {#if note?.tone !== undefined}
                  <span
                    class={[
                      "ring-background absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 md:ring-sidebar",
                      note.tone === "alert" ? "bg-destructive" : "bg-primary",
                    ]}
                    aria-hidden="true"
                  ></span>
                {/if}
              </span>
              <span class="flex min-w-0 flex-1 flex-col leading-tight">
                <span class="text-sm font-medium">{section.label}</span>
                {#if note !== undefined}
                  <span
                    class={[
                      "truncate text-xs",
                      note.tone === "alert"
                        ? "text-destructive"
                        : note.tone === "start"
                          ? "text-link"
                          : "text-muted-foreground",
                    ]}
                  >
                    {note.text}
                  </span>
                {/if}
              </span>
              <ChevronRightIcon class="text-muted-foreground size-4 shrink-0 md:hidden" />
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
  <div class="text-muted-foreground mt-auto flex items-center justify-between gap-4 px-1 text-xs md:px-2">
    <a
      href={browser.runtime.getURL(reportPagePath(undefined))}
      target="_blank"
      class="hover:text-foreground inline-flex items-center gap-1.5"
    >
      <BugIcon class="size-3.5" />
      Report a problem
    </a>
    <span>{version}</span>
  </div>
</nav>
