<script lang="ts">
  import type { CreditSource, LanguagePair } from "$lib/storage"
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down"
  import { andList, pairsByTarget } from "../languages"

  let { sources, offered }: { sources: Array<CreditSource>; offered: ReadonlyArray<LanguagePair> } = $props()

  /** The pairs to name for `source`, none when it is used for every pair the server offers. */
  const usedFor = (source: CreditSource): Array<LanguagePair> => {
    const languages = source.languages ?? []
    const covered = new Set(languages)
    return offered.every((pair) => covered.has(pair)) ? [] : languages
  }

  /** Sources the folded line names. The rest it counts. */
  const NAMED_SOURCES = 2

  let unfolded = $state(false)
  /** One source's credit is as short as a line that would unfold it. */
  const folds = $derived(sources.length > 1)
  const summary = $derived(
    andList.format([
      ...sources.slice(0, NAMED_SOURCES).map(({ name }) => name),
      ...(sources.length > NAMED_SOURCES ? [`${sources.length - NAMED_SOURCES} more`] : []),
    ]),
  )
</script>

<!-- The client writes the credit itself. Only the names and links come from the server. -->
<div class="text-muted-foreground flex flex-col gap-1">
  {#if folds}
    <button
      type="button"
      class="hover:text-foreground flex cursor-pointer items-start gap-1 self-start rounded-sm text-start"
      aria-expanded={unfolded}
      onclick={() => (unfolded = !unfolded)}
    >
      <span class="wrap-anywhere">{unfolded ? "Sources" : `Built from ${summary}`}</span>
      <ChevronDownIcon class={["mt-0.5 size-4 shrink-0", unfolded && "rotate-180"]} aria-hidden="true" />
    </button>
  {/if}
  {#if !folds || unfolded}
    <ul class="flex flex-col gap-1">
      {#each sources as source (source.url)}
        <li class="wrap-anywhere">
          Derived from <a class="text-foreground underline" href={source.url} target="_blank" rel="noreferrer"
            >{source.name}</a
          >{#if source.license !== undefined}, under {#if source.licenseUrl === undefined}{source.license}{:else}<a
                class="text-foreground underline"
                href={source.licenseUrl}
                target="_blank"
                rel="noreferrer">{source.license}</a
              >{/if}{/if}.{#if usedFor(source).length > 0}{" "}Used for {pairsByTarget(usedFor(source))}.{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
