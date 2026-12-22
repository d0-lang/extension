<script lang="ts">
  import PlusIcon from "@lucide/svelte/icons/plus"
  import XIcon from "@lucide/svelte/icons/x"
  import { Button } from "$lib/components/ui/button"
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
  } from "$lib/components/ui/dropdown-menu"
  import { languageName } from "$lib/languages"
  import { DECK_ROOT, deckFor, defaultDeck, removeAnkiDeck, setAnkiDeck, type AnkiDecks } from "$lib/storage"
  import DeckPicker from "./DeckPicker.svelte"
  import { MAX_ROWS, splitDecks } from "./decks"

  let {
    languages,
    chosen,
    decks,
  }: {
    languages: Array<string>
    /** The decks the user picked. */
    chosen: AnkiDecks
    /** Anki's decks. */
    decks: Array<string>
  } = $props()

  let picking = $state.raw<Array<string>>([])
  const rows = $derived(splitDecks(languages, chosen, picking))
  const folded = $derived(languages.length > MAX_ROWS)

  const toDefault = (language: string) => {
    picking = picking.filter((other) => other !== language)
    void removeAnkiDeck(language)
  }
</script>

<ul class="flex flex-col divide-y rounded-lg border">
  {#if rows.rest.length > 0}
    <li class="flex items-center justify-between gap-4 px-4 py-3">
      <span class="text-sm font-medium">Every language</span>
      <!-- Framed like the pickers under it, without their arrow, as the pattern is not to pick. -->
      <span
        class="flex h-8 min-w-0 items-center rounded-md border px-2.5 text-sm"
        title={rows.rest.map(defaultDeck).join("\n")}
      >
        {DECK_ROOT}::<span class="text-link">Language</span>
      </span>
    </li>
  {/if}
  {#each rows.own as language (language)}
    {@const name = languageName(language)}
    {#if folded}
      <li class="flex items-center gap-1 py-3 ps-4 pe-2">
        <span class="me-3 flex-1 text-sm font-medium">{name}</span>
        <div class="max-w-[65%] min-w-0">{@render picker(language, name)}</div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Use the default deck for {name}"
          title="Back to {defaultDeck(language)}. Cards already made stay where they are."
          onclick={() => toDefault(language)}
        >
          <XIcon />
        </Button>
      </li>
    {:else}
      <li class="grid items-center gap-x-4 gap-y-2 px-4 py-3 @min-[32rem]:grid-cols-[8rem_minmax(0,1fr)]">
        <span class="text-sm font-medium">{name}</span>
        {@render picker(language, name)}
      </li>
    {/if}
  {/each}
  {#if folded && rows.rest.length > 0}
    <li>
      <DropdownMenu>
        <DropdownMenuTrigger
          class="text-link hover:bg-accent/60 focus-visible:ring-ring flex w-full cursor-pointer items-center gap-1.5 rounded-b-lg px-4 py-3 text-sm font-medium outline-none focus-visible:ring-2"
        >
          <PlusIcon class="size-4" />
          Another deck for a language
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" class="max-h-80 w-56">
          {#each rows.rest as language (language)}
            <DropdownMenuItem onSelect={() => (picking = [...picking, language])}>
              {languageName(language)}
            </DropdownMenuItem>
          {/each}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  {/if}
</ul>

{#snippet picker(language: string, name: string)}
  <DeckPicker
    {decks}
    deck={deckFor(chosen, language)}
    label="Deck for {name}"
    pick={(deck) => void setAnkiDeck(language, deck)}
  />
{/snippet}
