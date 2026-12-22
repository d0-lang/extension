<script lang="ts">
  import { onMount } from "svelte"
  import XIcon from "@lucide/svelte/icons/x"
  import { Button } from "$lib/components/ui/button"
  import {
    blockContextSite,
    contextSending,
    getContextSites,
    getServerByLang,
    getServers,
    removeContextSite,
    sentenceServers,
  } from "$lib/storage"
  import { siteHost } from "./site-host"

  /** Unset until storage answers, so an empty list does not flash. */
  let blocked = $state<Array<string>>()
  /** Names of the servers that get sentences from every site, these too. */
  let everywhere = $state.raw<Array<string>>([])
  let draft = $state("")
  let draftError = $state<string>()

  const load = async () => {
    const [sites, servers, serverByLang] = await Promise.all([
      getContextSites(),
      getServers(),
      getServerByLang(),
    ])
    everywhere = sentenceServers(servers, serverByLang)
      .filter((server) => contextSending(server) === "all")
      .map(({ name }) => name)
    blocked = Object.keys(sites)
      .filter((host) => sites[host] === false)
      .sort()
  }

  onMount(() => {
    void load()
    // Another settings tab can change the blocked sites, and the choices above which servers go by them.
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && ["contextSites", "servers", "serverByLang"].some((key) => key in changes)) {
        void load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  })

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
  <h2 class="text-muted-foreground text-sm font-medium">Never send sentences from</h2>
  <!-- Not before the sites are read, so the row to add one does not move. -->
  <ul class={["flex flex-col divide-y rounded-lg border", blocked === undefined && "invisible"]}>
    {#each blocked ?? [] as host (host)}
      <li class="flex items-center justify-between gap-4 py-1.5 pr-1.5 pl-4">
        <span class="min-w-0 truncate text-sm" title={host}>{host}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Unblock {host}"
          title="Unblock"
          onclick={() => void removeContextSite(host)}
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
          aria-label="Sites to block, separated by commas"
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
  {#if everywhere.length > 0}
    <p class="text-muted-foreground text-sm">
      {everywhere.join(", ")}
      {everywhere.length === 1
        ? "is set to all sites, so it still gets"
        : "are set to all sites, so they still get"} them.
    </p>
  {/if}
</div>
