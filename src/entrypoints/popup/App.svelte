<script lang="ts">
  import { onMount } from "svelte"
  import BugIcon from "@lucide/svelte/icons/bug"
  import ClapperboardIcon from "@lucide/svelte/icons/clapperboard"
  import SettingsIcon from "@lucide/svelte/icons/settings"
  import ShieldAlertIcon from "@lucide/svelte/icons/shield-alert"
  import Deck from "$lib/components/Deck.svelte"
  import { Button } from "$lib/components/ui/button"
  import { Label } from "$lib/components/ui/label"
  import { Switch } from "$lib/components/ui/switch"
  import { getAnkiEnabled, getLookupEnabled, getSeeds, getServerIssues, setLookupEnabled } from "$lib/storage"
  import { reportPagePath } from "$lib/report-page"
  import { readSite, type SiteSwitches as SiteState } from "./site"
  import SiteSwitches from "./SiteSwitches.svelte"
  import SleepyLogo from "./SleepyLogo.svelte"

  let lookupEnabled = $state(false)
  /** Set once storage answers. Until then the popup is hidden, so the switch and the buttons do not move in. */
  let loaded = $state(false)
  let issueCount = $state(0)
  /** Words kept for Anki, while Anki is on. */
  let keptCount = $state(0)
  /** What can be switched for the site in the current tab, if anything. */
  let site = $state.raw<SiteState>()

  const currentTab = async () => (await browser.tabs.query({ active: true, currentWindow: true }))[0]

  onMount(async () => {
    // Each read counts on its own, and a failed one still shows the popup, so Settings and the rest stay reachable.
    const [enabled, issues, ankiEnabled, seeds, siteState] = await Promise.allSettled([
      getLookupEnabled(),
      getServerIssues(),
      getAnkiEnabled(),
      getSeeds(),
      currentTab().then((tab) => readSite(tab?.url)),
    ])
    if (enabled.status === "fulfilled") {
      lookupEnabled = enabled.value
    }
    if (issues.status === "fulfilled") {
      issueCount = Object.keys(issues.value).length
    }
    if (ankiEnabled.status === "fulfilled" && ankiEnabled.value && seeds.status === "fulfilled") {
      keptCount = seeds.value.length
    }
    if (siteState.status === "fulfilled") {
      site = siteState.value
    }
    loaded = true
  })

  const onToggle = async (checked: boolean) => {
    lookupEnabled = checked
    await setLookupEnabled(checked)
  }

  const openSetup = () => {
    void browser.tabs.create({ url: browser.runtime.getURL("/setup.html") })
    window.close()
  }

  const openReview = () => {
    void browser.tabs.create({ url: browser.runtime.getURL("/review.html") })
    window.close()
  }

  const openPlayer = () => {
    void browser.tabs.create({ url: browser.runtime.getURL("/player.html") })
    window.close()
  }

  // Next to the tab it reports on, so the popup keeps its size.
  const openReport = async () => {
    const tab = await currentTab()
    await browser.tabs.create({
      url: browser.runtime.getURL(reportPagePath(tab?.id)),
      ...(tab === undefined ? {} : { index: tab.index + 1 }),
    })
    window.close()
  }
</script>

<main class={["flex w-64 flex-col gap-4 p-4", !loaded && "invisible"]}>
  <div class="flex items-center gap-3">
    <!-- Mounted once loaded, so the logo does not doze off and wake up on every open. -->
    {#if loaded}
      <SleepyLogo awake={lookupEnabled} />
    {:else}
      <span class="w-6"></span>
    {/if}
    <Label for="lookup-enabled" class="flex-1 text-lg">Word lookup</Label>
    <Switch
      id="lookup-enabled"
      checked={lookupEnabled}
      onCheckedChange={(checked) => void onToggle(checked)}
    />
  </div>
  {#if issueCount > 0}
    <button
      type="button"
      class="bg-destructive/10 text-destructive hover:bg-destructive/20 flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-sm"
      onclick={openSetup}
    >
      <ShieldAlertIcon class="size-4 shrink-0" />
      {issueCount === 1 ? "A server needs" : `${issueCount} servers need`} your attention.
    </button>
  {/if}
  <div class="flex flex-col gap-2">
    {#if keptCount > 0}
      <Button
        size="lg"
        class="text-base [--deck-fill:var(--primary)] hover:[--deck-fill:color-mix(in_srgb,var(--primary)_80%,var(--background))]"
        onclick={openReview}
      >
        <Deck single={keptCount === 1} />
        {keptCount} kept {keptCount === 1 ? "word" : "words"}
      </Button>
    {/if}
    <Button variant="outline" size="lg" class="text-base" onclick={openPlayer}>
      <ClapperboardIcon />
      Watch a video file
    </Button>
    <div class="flex gap-2">
      <Button variant="outline" size="lg" class="flex-1 text-base" onclick={openSetup}>
        <SettingsIcon />
        Settings
      </Button>
      <Button
        variant="outline"
        size="icon-lg"
        aria-label="Report a problem"
        title="Report a problem"
        onclick={() => void openReport()}
      >
        <BugIcon />
      </Button>
    </div>
  </div>
  {#if site !== undefined}
    <SiteSwitches {site} disabled={!lookupEnabled} />
  {/if}
</main>
