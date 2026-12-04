<script lang="ts">
  import type { Snippet } from "svelte"
  import ChevronsUpDownIcon from "@lucide/svelte/icons/chevrons-up-down"
  import { Button } from "$lib/components/ui/button"
  import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuTrigger,
  } from "$lib/components/ui/dropdown-menu"
  import { Label } from "$lib/components/ui/label"
  import { Switch } from "$lib/components/ui/switch"
  import { pairName } from "$lib/languages"
  import type { LanguagePair, Shown } from "$lib/storage"

  /**
   * A switch for a part of each entry, with a menu under it that turns it off for some of `pairs`. The menu shows for
   * two pairs or more, where the switch alone is not enough, and for one that is off, so it can be turned on again.
   */
  let {
    id,
    title,
    description,
    shown,
    pairs,
    toggle,
    toggleIn,
  }: {
    id: string
    title: string
    description: Snippet
    shown: Shown
    /** The user's pairs, in their language order. */
    pairs: Array<LanguagePair>
    toggle: (on: boolean) => void
    toggleIn: (pair: LanguagePair, on: boolean) => void
  } = $props()

  const onCount = $derived(pairs.filter((pair) => !shown.off.includes(pair)).length)
</script>

<div class="flex flex-col gap-3 p-4">
  <div class="flex items-center justify-between gap-4">
    <div class="flex flex-col gap-0.5">
      <Label for={id}>{title}</Label>
      <p class="text-muted-foreground text-sm">{@render description()}</p>
    </div>
    <Switch {id} checked={shown.on} onCheckedChange={toggle} />
  </div>
  <!-- Under the text, from its left edge, so a longer count does not move it. -->
  {#if pairs.length > 1 || pairs.some((pair) => shown.off.includes(pair))}
    <DropdownMenu>
      <DropdownMenuTrigger disabled={!shown.on}>
        {#snippet child({ props })}
          <Button
            {...props}
            variant="outline"
            size="sm"
            class="w-48 justify-between self-start"
            aria-label="Languages for {title}"
          >
            {onCount === pairs.length ? "All languages" : `${onCount} of ${pairs.length} languages`}
            <ChevronsUpDownIcon class="text-muted-foreground" />
          </Button>
        {/snippet}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" class="max-h-80 min-w-56">
        {#each pairs as pair (pair)}
          <DropdownMenuCheckboxItem
            checked={!shown.off.includes(pair)}
            onCheckedChange={(on) => toggleIn(pair, on)}
          >
            {pairName(pair)}
          </DropdownMenuCheckboxItem>
        {/each}
      </DropdownMenuContent>
    </DropdownMenu>
  {/if}
</div>
