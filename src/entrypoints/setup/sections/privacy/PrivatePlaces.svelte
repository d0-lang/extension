<script lang="ts">
  import { onMount } from "svelte"
  import XIcon from "@lucide/svelte/icons/x"
  import ChevronsUpDownIcon from "@lucide/svelte/icons/chevrons-up-down"
  import { Button } from "$lib/components/ui/button"
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
  } from "$lib/components/ui/dropdown-menu"
  import { Label } from "$lib/components/ui/label"
  import { Switch } from "$lib/components/ui/switch"
  import {
    PRIVATE_KEYS,
    blockContextSite,
    getContextSites,
    getPrivateLookups,
    getPrivateWindows,
    getServerByLang,
    getServers,
    setPrivateLookups,
    setPrivateWindows,
    trustedServers,
    unblockSites,
    type PrivateLookups,
  } from "$lib/storage"
  import { siteHost } from "./site-host"

  const names = new Intl.ListFormat("en", { type: "conjunction" })

  /** Unset until storage answers, so an empty list does not flash. */
  let blocked = $state<Array<string>>()
  let windows = $state(true)
  /** Whether the browser lets the extension run in incognito windows at all. */
  let allowed = $state(true)
  /** Names of the servers trusted with private places. */
  let trusted = $state.raw<Array<string>>([])
  let lookups = $state<PrivateLookups>("trusted")
  let draft = $state("")
  let draftError = $state<string>()

  const load = async () => {
    const [sites, servers, serverByLang, ...rest] = await Promise.all([
      getContextSites(),
      getServers(),
      getServerByLang(),
      getPrivateWindows(),
      getPrivateLookups(),
      browser.extension.isAllowedIncognitoAccess(),
    ])
    ;[windows, lookups, allowed] = rest
    trusted = trustedServers(servers, serverByLang).map(({ name }) => name)
    blocked = Object.keys(sites)
      .filter((host) => sites[host] === false)
      .sort()
  }

  onMount(() => {
    void load()
    // Another settings tab can change these, and the choices above which servers are trusted.
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && [...PRIVATE_KEYS, "servers", "serverByLang"].some((key) => key in changes)) {
        void load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  })

  const windowsName = import.meta.env.FIREFOX ? "Private windows" : "Incognito windows"
  const allowSetting = import.meta.env.FIREFOX ? "Run in Private Windows" : "Allow in Incognito"

  const choices = $derived<Array<{ value: PrivateLookups; label: string }>>([
    { value: "trusted", label: `Only ${names.format(trusted)}` },
    { value: "every", label: "Every server, word only" },
  ])

  const pickLookups = (value: string) => {
    const choice = choices.find((option) => option.value === value)
    if (choice !== undefined) {
      lookups = choice.value
      void setPrivateLookups(choice.value)
    }
  }

  const switchWindows = (on: boolean) => {
    windows = on
    void setPrivateWindows(on)
  }

  /** Blocks every site in the draft. Entries that are not a site stay in the draft to fix. */
  const addBlocked = async (event: SubmitEvent) => {
    event.preventDefault()
    const entries = draft.split(/[,\s]+/).filter((entry) => entry !== "")
    const invalid = entries.filter((entry) => siteHost(entry) === undefined)
    draft = invalid.join(", ")
    draftError =
      invalid.length === 0 ? undefined : `Not a site: ${draft}. Enter sites like gmail.com, or links to them.`
    for (const entry of entries) {
      const host = siteHost(entry)
      if (host !== undefined) {
        // One at a time, since each write reads the list the last one left.
        await blockContextSite(host)
      }
    }
  }
</script>

<div class="flex flex-col gap-2">
  <h2 class="text-muted-foreground text-sm font-medium">Private places</h2>
  <!-- Not before the sites are read, so the row to add one does not move. -->
  <ul class={["flex flex-col divide-y rounded-lg border", blocked === undefined && "invisible"]}>
    <li class="flex items-center justify-between gap-4 px-4 py-3">
      <div class="flex min-w-0 flex-col gap-0.5">
        <Label for="private-windows">{windowsName}</Label>
        {#if !allowed}
          <p class="text-muted-foreground text-sm">
            Lookup is off there until you turn on “{allowSetting}” for the extension in your browser.
          </p>
        {/if}
      </div>
      <Switch id="private-windows" checked={windows} onCheckedChange={switchWindows} />
    </li>
    {#each blocked ?? [] as host (host)}
      <li class="flex items-center justify-between gap-4 py-1.5 pr-1.5 pl-4">
        <span class="min-w-0 truncate text-sm" title={host}>{host}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Remove {host}"
          title="Remove"
          onclick={() => void unblockSites([host])}
        >
          <XIcon />
        </Button>
      </li>
    {/each}
    <li>
      <form
        class="focus-within:ring-ring flex h-11 items-center gap-2 rounded-lg pr-1.5 pl-4 focus-within:ring-2"
        onsubmit={(event) => void addBlocked(event)}
      >
        <input
          bind:value={draft}
          class="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm"
          placeholder="Add a site…"
          title="Several at once work too, separated by commas"
          aria-label="Private sites to add, separated by commas"
          aria-invalid={draftError !== undefined}
          inputmode="url"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          oninput={() => (draftError = undefined)}
        />
        {#if draft.trim() !== ""}
          <Button type="submit" variant="outline" size="sm">Add</Button>
        {/if}
      </form>
    </li>
  </ul>
  {#if draftError !== undefined}
    <p class="text-destructive text-sm" role="alert">{draftError}</p>
  {/if}
  {#if blocked === undefined}
    <!-- Not read yet. -->
  {:else if trusted.length === 0}
    <p class="text-muted-foreground text-sm">
      Servers get only the word from here.
      {#if lookups === "trusted"}
        Once one is set to “From all sites”, the others get nothing.
      {/if}
    </p>
  {:else}
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3">
      <span class="text-sm font-medium">Look up there with</span>
      <DropdownMenu>
        <DropdownMenuTrigger>
          {#snippet child({ props })}
            <Button {...props} variant="outline" class="max-w-full min-w-0" aria-label="Look up there with">
              <span class="truncate">{choices.find(({ value }) => value === lookups)?.label}</span>
              <ChevronsUpDownIcon class="text-muted-foreground" />
            </Button>
          {/snippet}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="min-w-56">
          <DropdownMenuRadioGroup value={lookups} onValueChange={pickLookups}>
            {#each choices as { value, label } (value)}
              <DropdownMenuRadioItem {value} closeOnSelect>{label}</DropdownMenuRadioItem>
            {/each}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  {/if}
</div>
