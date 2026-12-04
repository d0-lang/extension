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
   * A switch for a part of each entry, with a menu beside it that turns it off for some of `pairs`. The menu only
   * shows for two pairs or more, where the switch alone is not enough.
   */
  let {
    id,
    title,
    description,
    shown,
    pairs,
    change,
  }: {
    id: string
    title: string
    description: Snippet
    shown: Shown
    /** The user's pairs, in their language order. */
    pairs: Array<LanguagePair>
    change: (next: Shown) => void
  } = $props()

  const onCount = $derived(pairs.filter((pair) => !shown.off.includes(pair)).length)

  const setPair = (pair: LanguagePair, on: boolean) => {
    const others = shown.off.filter((other) => other !== pair)
    change({ ...shown, off: on ? others : [...others, pair] })
  }
</script>

<div class="flex flex-wrap items-center justify-between gap-4 p-4">
  <div class="flex flex-col gap-0.5">
    <Label for={id}>{title}</Label>
    <p class="text-muted-foreground text-sm">{@render description()}</p>
  </div>
  <div class="flex items-center gap-3">
    <Switch {id} checked={shown.on} onCheckedChange={(on) => change({ ...shown, on })} />
    {#if pairs.length > 1}
      <DropdownMenu>
        <DropdownMenuTrigger disabled={!shown.on}>
          {#snippet child({ props })}
            <!-- One width whatever it says, so the switch beside it stays put. -->
            <Button
              {...props}
              variant="outline"
              size="sm"
              class="w-44 justify-between"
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
              onCheckedChange={(on) => setPair(pair, on)}
            >
              {pairName(pair)}
            </DropdownMenuCheckboxItem>
          {/each}
        </DropdownMenuContent>
      </DropdownMenu>
    {/if}
  </div>
</div>
