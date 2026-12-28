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
  import { isLoopback } from "$lib/dict/url"
  import { contextSending, getServers, isTrusted, setServerContext, type ContextSending } from "$lib/storage"

  /**
   * Which sites each server gets sentences from. Only servers that take sentences are listed, and those on this
   * computer or trusted already, as the choice also says whether private places trust a server.
   */

  type Row = { url: string; key: string; name: string; sending: ContextSending }

  const choices: Array<{ value: ContextSending; label: string }> = [
    { value: "all", label: "From all sites" },
    { value: "unblocked", label: "Except private places" },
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
      .filter(
        (server) =>
          server.features?.includes("context") === true || isLoopback(server.url) || isTrusted(server),
      )
      .map((server) => ({
        url: server.url,
        key: server.key,
        name: server.name,
        sending: contextSending(server),
      }))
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

  const pick = async (row: Row, value: string) => {
    const choice = choices.find((option) => option.value === value)
    if (choice !== undefined) {
      error = await setServerContext(row, choice.value).match(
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
      {#each rows as row (row.url)}
        {@const { url, name, sending } = row}
        <li class="flex items-center justify-between gap-4 px-4 py-3">
          <span class="min-w-0 truncate text-sm font-medium" title={url}>{name}</span>
          <DropdownMenu>
            <DropdownMenuTrigger>
              {#snippet child({ props })}
                <Button {...props} variant="outline" class="shrink-0" aria-label="Sentences for {name}">
                  <span class="truncate">{choices.find(({ value }) => value === sending)?.label}</span>
                  <ChevronsUpDownIcon class="text-muted-foreground" />
                </Button>
              {/snippet}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="min-w-48">
              <DropdownMenuRadioGroup value={sending} onValueChange={(value) => void pick(row, value)}>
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
