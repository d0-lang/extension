<script lang="ts">
  import { Label } from "$lib/components/ui/label"
  import { Switch } from "$lib/components/ui/switch"
  import { blockContextSite, isSiteBlocked, unblockSite } from "$lib/storage"
  import { setSubtitleSwitch } from "$lib/subtitle-sites"
  import type { SiteSwitches } from "./site"

  /** What can be switched for the site in the current tab. `disabled` while lookup is off, which turns off both. */
  let { site, disabled }: { site: SiteSwitches; disabled: boolean } = $props()

  // Read once, as the popup opens. After that these are what the user set.
  let sentences = $derived(site.sentences)
  let subtitles = $derived(site.subtitles?.on)

  const sendSentences = async (on: boolean) => {
    sentences = on
    // Back to the entry that was there, which can be a parent domain.
    await (on ? unblockSite(site.host, site.name) : blockContextSite(site.name))
    // A wider block from settings can have come meanwhile.
    sentences = !(await isSiteBlocked(site.host))
  }

  const showSubtitles = async (on: boolean) => {
    if (site.subtitles !== undefined) {
      subtitles = on
      await setSubtitleSwitch(site.subtitles.site, on)
    }
  }
</script>

<div class="-mx-4 flex flex-col gap-3 border-t px-4 pt-3.5">
  <h2 class="text-muted-foreground truncate text-xs" title={site.name}>On {site.name}</h2>
  {#if sentences !== undefined}
    <div class="flex items-center gap-3">
      <Label for="site-sentences" class="flex-1">Send sentences</Label>
      <Switch
        id="site-sentences"
        checked={sentences}
        {disabled}
        onCheckedChange={(on) => void sendSentences(on)}
      />
    </div>
  {/if}
  {#if subtitles !== undefined}
    <div class="flex items-center gap-3">
      <Label for="site-subtitles" class="flex-1">Clickable subtitles</Label>
      <Switch
        id="site-subtitles"
        checked={subtitles}
        {disabled}
        onCheckedChange={(on) => void showSubtitles(on)}
      />
    </div>
  {/if}
</div>
