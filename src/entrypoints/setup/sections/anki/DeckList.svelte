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
  import { deckFor, defaultDeck, removeAnkiDeck, setAnkiDeck, type AnkiDecks } from "$lib/storage"
  import DeckPicker from "./DeckPicker.svelte"
  import { defaultDecksText, MAX_ROWS, splitDecks } from "./decks"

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
    <li class="grid items-center gap-x-4 gap-y-1 px-4 py-3 @min-[32rem]:grid-cols-[10rem_minmax(0,1fr)]">
      <span class="text-sm font-medium">
        {rows.own.length === 0 ? "Every language" : "Every other language"}
      </span>
      <span class="text-muted-foreground text-sm wrap-anywhere" title={rows.rest.map(defaultDeck).join("\n")}>
        {defaultDecksText(rows.rest)}
      </span>
    </li>
  {/if}
  {#each rows.own as language (language)}
    {@const name = languageName(language)}
    <li class="grid items-center gap-x-4 gap-y-2 px-4 py-3 @min-[32rem]:grid-cols-[10rem_minmax(0,1fr)]">
      <span class="text-sm font-medium">{name}</span>
      <div class="flex min-w-0 items-center gap-1">
        <div class="min-w-0 flex-1">
          <DeckPicker
            {decks}
            deck={deckFor(chosen, language)}
            label="Deck for {name}"
            pick={(deck) => void setAnkiDeck(language, deck)}
          />
        </div>
        {#if folded}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Use the default deck for {name}"
            title="Back to {defaultDeck(language)}. Cards already made stay where they are."
            onclick={() => toDefault(language)}
          >
            <XIcon />
          </Button>
        {/if}
      </div>
    </li>
  {/each}
</ul>
{#if folded && rows.rest.length > 0}
  <DropdownMenu>
    <DropdownMenuTrigger>
      {#snippet child({ props })}
        <Button {...props} variant="outline" size="sm" class="self-start">
          <PlusIcon />
          Another deck for a language
        </Button>
      {/snippet}
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" class="max-h-80 min-w-48">
      {#each rows.rest as language (language)}
        <DropdownMenuItem onSelect={() => (picking = [...picking, language])}>
          {languageName(language)}
        </DropdownMenuItem>
      {/each}
    </DropdownMenuContent>
  </DropdownMenu>
{/if}
