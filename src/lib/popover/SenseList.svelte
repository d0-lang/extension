<script lang="ts">
  import type { Snippet } from "svelte"
  import type { LookupEntry } from "$lib/dict/types"

  /**
   * An entry's numbered senses. A word with many shows the first few and a button for the rest: the common verbs have
   * twenty or thirty, which push what comes after them (the endings, a construction) out of sight.
   */
  let {
    senses,
    item,
    end,
  }: {
    senses: LookupEntry["senses"]
    /** One sense. `end` goes on its last line. */
    item: Snippet<[LookupEntry["senses"][number], Snippet | undefined]>
    /** Goes after the last sense shown. */
    end?: Snippet
  } = $props()

  /** How many show at first, and the most that show without a button: one for a sense or two takes their place. */
  const FIRST = 5
  const UNFOLDED = 7

  /** The senses unfolded: another tab shows its own entry in this same list. */
  let unfolded = $state.raw<LookupEntry["senses"]>()
  const shown = $derived(unfolded === senses || senses.length <= UNFOLDED ? senses : senses.slice(0, FIRST))
  const more = $derived(senses.length - shown.length)

  let list = $state<HTMLElement>()
  const unfold = () => {
    unfolded = senses
    // The button is gone, so its focus goes to the list it was under.
    list?.focus({ preventScroll: true })
  }
</script>

<!-- Two-digit numbers need the wider indent, or they run into the bar beside the whole word's entries. -->
<ol
  bind:this={list}
  tabindex="-1"
  class={["flex list-decimal flex-col gap-1 outline-none", shown.length < 10 ? "ps-5" : "ps-7"]}
  dir="auto"
>
  {#each shown as sense, index (index)}
    <!-- Clears the Sources link floating in it, as a list item cannot be a flow root and keep its number. -->
    <li class="wrap-anywhere after:clear-both after:block">
      {@render item(sense, more === 0 && index === shown.length - 1 ? end : undefined)}
    </li>
  {/each}
</ol>
{#if more > 0}
  <div class="flow-root ps-5">
    <button
      type="button"
      data-more
      class="text-muted-foreground hover:text-foreground cursor-pointer text-xs underline underline-offset-2"
      onclick={unfold}>{more} more meanings</button
    >{@render end?.()}
  </div>
{/if}
