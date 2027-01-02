<script lang="ts">
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right"
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert"
  import type { KeepState } from "$lib/anki/keep"
  import Deck from "$lib/components/Deck.svelte"
  import { playDeck } from "$lib/components/deck"
  import { linkSense, playableAudio } from "$lib/dict/entries"
  import { isArabic } from "$lib/dict/script"
  import type { LookupEntry } from "$lib/dict/types"
  import type { PairLabels } from "$lib/storage"
  import type { AudioPlayer } from "./audio.svelte"
  import { formLines, headwordLabels } from "./forms"
  import LabelTag from "./LabelTag.svelte"
  import PlayButton from "./PlayButton.svelte"
  import SenseExamples from "./SenseExamples.svelte"
  import { isUserKeep } from "./keyboard"
  import { explanationOf, posName } from "./labels"
  import SourcesButton from "./SourcesButton.svelte"

  let {
    entries,
    language,
    server,
    labels,
    showIpa,
    showLabels,
    audio,
    follow,
    sources,
    whole = 0,
    keep,
    byPad = false,
  }: {
    entries: Array<LookupEntry>
    /** The key of the route `entries` came from, which a `see` link is looked up in. */
    language: string | undefined
    /** The server that sent `entries`, whose own host may serve their audio. */
    server: string | undefined
    /** The server's explanations of the labels it sends for the pair `entries` are in. */
    labels: PairLabels
    showIpa: boolean
    showLabels: boolean
    audio: AudioPlayer
    follow: (target: string, language: string | undefined) => void
    /** Opens the sources, from a link at the end of the last sense. */
    sources?: () => void
    /** How many entries, from the top, are the whole word's own. A bar beside them sets them apart from a part's entries. */
    whole?: number
    /** Keeping entries for Anki, while it is on. `toggle` gets the entries shown and the index of the one pressed. */
    keep?: {
      state: (entry: LookupEntry) => KeepState | undefined
      toggle: (entries: Array<LookupEntry>, index: number) => void
    }
    /** Whether a gamepad opened the popover. */
    byPad?: boolean
  } = $props()

  const keepTitle = (state: KeepState | undefined): string => {
    const anki = state?.anki === true ? ", and Anki has a card for it already" : ""
    if (state?.here === true) {
      return `Kept for Anki${anki}. Press to remove it (Q)`
    }
    if (state?.elsewhere === true) {
      return `Kept from another sentence${anki}. Press to keep this one too (Q)`
    }
    return state?.anki === true
      ? "Anki has a card for it already. Press to keep it again (Q)"
      : "Keep for Anki (Q)"
  }
</script>

{#if whole > 0}
  <div class="relative flex flex-col gap-2">
    <!-- In the panel's side padding, so the entries line up with those under it. -->
    <span class="bg-link/80 absolute inset-y-0 -left-1.5 w-0.5 rounded-full" aria-hidden="true"></span>
    {#each entries.slice(0, whole) as entry, index (index)}
      {@render entryItem(entry, index)}
    {/each}
  </div>
{/if}
{#each entries.slice(whole) as entry, offset (offset)}
  {@render entryItem(entry, whole + offset)}
{/each}

{#snippet entryItem(entry: LookupEntry, index: number)}
  {@const url = playableAudio(entry, server)?.url}
  <!-- E plays the headword, or else the first form that has a recording. -->
  {@const keyed = url ?? entry.forms?.map((form) => playableAudio(form, server)?.url).find(Boolean)}
  <section class="flex flex-col gap-1.5" data-audio={keyed}>
    <div class="flex flex-col">
      <!-- First, as it is the word on the page. -->
      {#each formLines(entry, showIpa, showLabels) as line, lineIndex (lineIndex)}
        {@const played = line.forms.flatMap((form) => {
          const recording = playableAudio(form, server)?.url
          return recording === undefined ? [] : [{ recording, text: form.text }]
        })}
        <div class="mb-0.5 flex items-start gap-2" data-form>
          <p class="min-w-0 flex-1 leading-6 wrap-anywhere">
            {#each line.forms as form, formIndex (formIndex)}{#if formIndex > 0}{" / "}{/if}<span
                class={isArabic(form.text) ? "text-xl" : "text-base"}
                dir="auto">{form.text}</span
              >{#if (form.pron?.reading || form.text) !== form.text}{" "}<span dir="auto"
                  >{form.pron?.reading}</span
                >{/if}{@render ipaOf(form.pron?.ipa)}{/each}{@render tags(
              line.labels,
            )}{#if line.gloss !== undefined}{" "}<span class="ps-1">{line.gloss}</span>{/if}
          </p>
          {#each played as { recording, text }, playedIndex (playedIndex)}
            <PlayButton url={recording} word={text} {audio} byKey={recording === keyed} />
          {/each}
        </div>
      {/each}
      <div class="flex items-start gap-2">
        <!-- Inline, so the tags follow a long headword onto its last line. -->
        <div class="min-w-0 flex-1 leading-6 wrap-anywhere">
          <!-- Bold runs the vowel marks of Arabic together, and many fonts draw its letters small. -->
          <h2
            class={["inline", isArabic(entry.lemma) ? "text-xl font-normal" : "text-base font-semibold"]}
            dir="auto"
          >
            {entry.lemma}
          </h2>
          {@render ipaOf(entry.pron?.ipa)}{#if posName(entry.pos) !== ""}{" "}<span
              class="text-muted-foreground text-xs">{posName(entry.pos)}</span
            >{/if}{@render tags(showLabels ? headwordLabels(entry) : [])}
        </div>
        {#if keep !== undefined}
          {@const state = keep.state(entry)}
          {@const here = state?.here === true}
          <button
            type="button"
            data-keep
            class={[
              "relative inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md",
              here
                ? "bg-link/15 text-link [--deck-fill:color-mix(in_srgb,var(--link)_15%,var(--popover))]"
                : "bg-muted text-foreground hover:bg-accent [--deck-fill:var(--muted)] hover:[--deck-fill:var(--accent)]",
            ]}
            aria-label={here
              ? `Remove ${entry.lemma} from the words kept for Anki`
              : `Keep ${entry.lemma} for Anki`}
            aria-pressed={here}
            title={keepTitle(state)}
            onclick={(event) => {
              if (isUserKeep(event)) {
                playDeck(event.currentTarget, here ? "undo" : "keep")
                keep.toggle(entries, index)
              }
            }}
          >
            <Deck class="size-4" />
            {#if state?.anki === true}
              <!-- In the corner the plus does not pop from, so a keep still plays in full. -->
              <span
                class="bg-popover text-foreground absolute -right-1 -bottom-1 inline-flex rounded-full p-px"
                aria-hidden="true"
              >
                <TriangleAlert class="size-2.5" strokeWidth={3} />
              </span>
            {/if}
          </button>
        {/if}
        {#if url !== undefined}
          <PlayButton {url} word={entry.lemma} {audio} byKey />
        {/if}
      </div>
      <!-- Kana words often come with themselves as the reading. -->
      {#if entry.pron?.reading !== undefined && entry.pron.reading !== entry.lemma}
        <p class="wrap-anywhere" dir="auto">{entry.pron.reading}</p>
      {/if}
    </div>
    <!-- Two-digit numbers need the wider indent, or they run into the bar beside the whole word's entries. -->
    <ol class={["flex list-decimal flex-col gap-1", entry.senses.length < 10 ? "ps-5" : "ps-7"]} dir="auto">
      {#each entry.senses as sense, senseIndex (senseIndex)}
        {@const linked = linkSense(sense.glosses.join("; "), sense.see ?? [])}
        {@const end =
          sources !== undefined && index === entries.length - 1 && senseIndex === entry.senses.length - 1
            ? sourcesLink
            : undefined}
        <!-- Clears the Sources link floating in it, as a list item cannot be a flow root and keep its number. -->
        <li class="wrap-anywhere after:clear-both after:block">
          {#each linked.parts as part, partIndex (partIndex)}{#if part.target === undefined}{part.text}{:else}{@render seeLink(
                part.text,
                part.target,
                language,
              )}{/if}{/each}{#if linked.unfound.length > 0}; see {#each linked.unfound as target, targetIndex (target)}{targetIndex >
              0
                ? ", "
                : ""}{@render seeLink(target, target, language)}{/each}{/if}
          {#if sense.examples !== undefined && sense.examples.length > 0}
            <SenseExamples examples={sense.examples} {end} />
          {:else}
            {@render end?.()}
          {/if}
        </li>
      {/each}
    </ol>
    {#if entry.senses.length === 0 && index === entries.length - 1}
      <div class="flow-root">{@render sourcesLink()}</div>
    {/if}
  </section>
{/snippet}

{#snippet ipaOf(ipa: ReadonlyArray<string> | undefined)}
  {#if showIpa && ipa !== undefined && ipa.length > 0}{" "}<span class="text-muted-foreground text-xs"
      >{ipa.join(" ")}</span
    >{/if}
{/snippet}

{#snippet tags(shown: ReadonlyArray<string>)}
  {#each shown as label, labelIndex (labelIndex)}{" "}<LabelTag
      {label}
      explanation={explanationOf(labels, label)}
      {byPad}
    />{/each}
{/snippet}

{#snippet sourcesLink()}
  {#if sources !== undefined}
    <SourcesButton open={sources} />
  {/if}
{/snippet}

{#snippet seeLink(text: string, target: string, language: string | undefined)}
  <!-- Not a button, which would stay one box and push a long link onto its own line.
       Not an anchor, because Zen opens Alt + click on any anchor in its Glance overlay before the page sees the click. -->
  <span
    role="link"
    tabindex="0"
    class="cursor-pointer underline underline-offset-2"
    onclick={() => follow(target, language)}
    onkeydown={(event) => {
      if (event.key === "Enter") {
        event.preventDefault()
        follow(target, language)
      }
    }}
    >{text}<!-- The word joiner keeps the icon on the same line as the last letter. -->&#x2060;<ArrowUpRight
      class="ml-px inline size-2.5 align-text-top opacity-60"
      aria-hidden="true"
    /></span
  >
{/snippet}
