<script lang="ts">
  import { onMount } from "svelte"
  import ChevronsUpDownIcon from "@lucide/svelte/icons/chevrons-up-down"
  import { Button } from "$lib/components/ui/button"
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
  } from "$lib/components/ui/dropdown-menu"
  import { contextSending, getServers, setServerContext, type ContextSending } from "$lib/storage"

  /** Which sites each server gets sentences from. Only servers that take sentences are listed. */

  type Row = { url: string; name: string; sending: ContextSending }

  const choices: Array<{ value: ContextSending; label: string }> = [
    { value: "all", label: "From all sites" },
    { value: "unblocked", label: "Except blocked sites" },
    { value: "none", label: "Never" },
  ]

  /** Unset until storage answers, so the line for an empty list does not flash. */
  let rows = $state.raw<Array<Row>>()
  let bound = $state(0)
  let error = $state("")

  const load = async () => {
    const servers = Object.values(await getServers())
    bound = servers.length
    rows = servers
      .filter(({ features }) => features?.includes("context") === true)
      .map((server) => ({ url: server.url, name: server.name, sending: contextSending(server) }))
  }

  onMount(() => {
    void load()
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && "servers" in changes) {
        void load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  })

  const pick = async (url: string, value: string) => {
    const choice = choices.find((option) => option.value === value)
    if (choice !== undefined) {
      error = await setServerContext(url, choice.value).match(
        () => "",
        ({ message }) => message,
      )
    }
  }
</script>

<div class="flex flex-col gap-2">
  {#if rows === undefined}
    <!-- Not read yet. -->
  {:else if rows.length === 0}
    <p class="text-muted-foreground text-sm">
      {bound === 0 ? "Add a dictionary server to choose for it." : "None of your servers take sentences."}
    </p>
  {:else}
    <ul class="flex flex-col divide-y rounded-lg border">
      {#each rows as { url, name, sending } (url)}
        <li class="grid items-center gap-x-4 gap-y-2 px-4 py-3 @min-[32rem]:grid-cols-[minmax(0,1fr)_14rem]">
          <span class="min-w-0 truncate text-sm font-medium" title={url}>{name}</span>
          <DropdownMenu>
            <DropdownMenuTrigger>
              {#snippet child({ props })}
                <Button
                  {...props}
                  variant="outline"
                  class="w-full min-w-0 justify-between"
                  aria-label="Sentences for {name}"
                >
                  <span class="truncate">{choices.find(({ value }) => value === sending)?.label}</span>
                  <ChevronsUpDownIcon class="text-muted-foreground" />
                </Button>
              {/snippet}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="min-w-56">
              <DropdownMenuRadioGroup value={sending} onValueChange={(value) => void pick(url, value)}>
                {#each choices as { value, label } (value)}
                  <DropdownMenuRadioItem {value} closeOnSelect>{label}</DropdownMenuRadioItem>
                {/each}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      {/each}
    </ul>
  {/if}
  {#if error !== ""}
    <p class="text-destructive text-sm" role="alert">{error}</p>
  {/if}
</div>
