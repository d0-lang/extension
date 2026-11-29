<script lang="ts">
  import { onMount } from "svelte"
  import CheckIcon from "@lucide/svelte/icons/check"
  import ChevronLeftIcon from "@lucide/svelte/icons/chevron-left"
  import { languageName } from "$lib/languages"
  import { keepFocus } from "./keys"
  import { allLanguages, dictionaryLanguages, matchingLanguages } from "./languages"
  import { ITEM } from "./menu"

  /** The menu's list of languages to set for a subtitle file: the dictionaries' first, then all the others. */
  let {
    name,
    chosen,
    onChoose,
    onBack,
  }: {
    /** The file the language is for. */
    name: string
    /** Unset while the language is told from the file. */
    chosen: string | undefined
    onChoose: (lang: string | undefined) => void
    onBack: () => void
  } = $props()

  const all = allLanguages()
  let mine = $state.raw<Array<string>>([])
  let query = $state("")
  let input: HTMLInputElement
  const found = $derived(matchingLanguages(query, mine, all))

  onMount(() => {
    void dictionaryLanguages()
      .then((languages) => {
        mine = languages
      })
      .catch(() => {})
    // Not by touch, where it would bring the keyboard up over the list.
    if (matchMedia("(pointer: fine)").matches) {
      input.focus()
    }
  })
</script>

{#snippet choice(lang: string | undefined, label: string)}
  <button
    type="button"
    role="menuitemradio"
    aria-checked={lang === chosen}
    class={ITEM}
    onmousedown={keepFocus}
    onclick={() => onChoose(lang)}
  >
    <CheckIcon class={["size-4 shrink-0", lang !== chosen && "invisible"]} />
    {label}
  </button>
{/snippet}

<button type="button" role="menuitem" class={ITEM} onmousedown={keepFocus} onclick={onBack}>
  <ChevronLeftIcon class="size-4 shrink-0" />
  <span class="flex min-w-0 flex-col">
    <span class="font-medium">Language</span>
    <span class="truncate text-xs opacity-60">{name}</span>
  </span>
</button>
<input
  bind:this={input}
  bind:value={query}
  type="search"
  placeholder="Search languages"
  aria-label="Search languages"
  class="mx-1 my-1 rounded-md bg-white/10 px-2 py-1.5 outline-none placeholder:text-white/50"
/>
<div class="max-h-[min(15rem,40dvh)] overflow-y-auto">
  {#if query.trim() === ""}
    {@render choice(undefined, "Detect automatically")}
  {/if}
  {#each found.first as lang (lang)}
    {@render choice(lang, languageName(lang))}
  {/each}
  {#if found.first.length > 0 && found.rest.length > 0}
    <div class="my-1 h-px bg-white/10"></div>
  {/if}
  {#each found.rest as lang (lang)}
    {@render choice(lang, languageName(lang))}
  {/each}
  {#if found.first.length === 0 && found.rest.length === 0}
    <p class="px-2 py-1.5 opacity-60">No such language.</p>
  {/if}
</div>
