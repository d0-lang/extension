<script lang="ts">
  import { onMount } from "svelte"
  import HighlighterIcon from "@lucide/svelte/icons/highlighter"
  import MonitorIcon from "@lucide/svelte/icons/monitor"
  import MoonIcon from "@lucide/svelte/icons/moon"
  import SunIcon from "@lucide/svelte/icons/sun"
  import UnderlineIcon from "@lucide/svelte/icons/underline"
  import EyeIcon from "@lucide/svelte/icons/eye"
  import { Button } from "$lib/components/ui/button"
  import { Dialog, DialogContent, DialogHeader, DialogTitle } from "$lib/components/ui/dialog"
  import { ToggleGroupItem } from "$lib/components/ui/toggle-group"
  import {
    getMarkStyle,
    getShownIpa,
    getShownLabels,
    getTheme,
    setMarkStyle,
    setShownIpa,
    setShownLabels,
    setTheme,
    type LanguagePair,
    type MarkStyle,
    type Shown,
    type Theme,
  } from "$lib/storage"
  import Choice from "../../controls/Choice.svelte"
  import SectionTitle from "../../layout/SectionTitle.svelte"
  import LanguageOrder from "./LanguageOrder.svelte"
  import { LANGUAGE_KEYS, orderedLanguages } from "./languages"
  import PopoverPreview from "./PopoverPreview.svelte"
  import ShownSwitch from "./ShownSwitch.svelte"
  import { canUnderline } from "./underline"

  const themes = [
    { value: "system", label: "System", icon: MonitorIcon },
    { value: "light", label: "Light", icon: SunIcon },
    { value: "dark", label: "Dark", icon: MoonIcon },
  ] satisfies Array<{ value: Theme; label: string; icon: typeof SunIcon }>

  const markStyles = [
    { value: "tint", label: "Tint", icon: HighlighterIcon },
    { value: "underline", label: "Underline", icon: UnderlineIcon },
  ] satisfies Array<{ value: MarkStyle; label: string; icon: typeof SunIcon }>

  let theme = $state<Theme>("system")
  /** The preview in a dialog, on screens without room for it beside the settings. */
  let previewOpen = $state(false)
  let shownIpa = $state.raw<Shown>({ on: true, off: [] })
  let shownLabels = $state.raw<Shown>({ on: true, off: [] })
  /** Each pair once, in the language order, for the menus that turn IPA and labels off in some. */
  let pairs = $state.raw<Array<LanguagePair>>([])
  let markStyle = $state<MarkStyle>("tint")
  /** Without the underline, tint is the only style left, so the choice is not shown. */
  let underlines = $state(false)
  /** Set once the settings are read, so the defaults do not show first and then change. */
  let loaded = $state(false)
  /** Set once the language order is read, so the list does not appear after the rest. */
  let orderLoaded = $state(false)

  const loadPairs = async () => {
    const { order } = await orderedLanguages()
    pairs = [...new Set(order.map(({ lang }) => lang))]
  }

  onMount(() => {
    void (async () => {
      const [storedTheme, storedIpa, storedLabels, storedMark, drawsUnderline] = await Promise.all([
        getTheme(),
        getShownIpa(),
        getShownLabels(),
        getMarkStyle(),
        canUnderline(),
        loadPairs(),
      ])
      theme = storedTheme
      shownIpa = storedIpa
      shownLabels = storedLabels
      markStyle = storedMark
      underlines = drawsUnderline
      loaded = true
    })()
    // Adding a server or a language changes the pairs, from this tab or another.
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && LANGUAGE_KEYS.some((key) => key in changes)) {
        void loadPairs()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  })

  const onTheme = async (next: string) => {
    const picked = themes.find((option) => option.value === next)
    if (picked === undefined) {
      return
    }
    theme = picked.value
    await setTheme(picked.value)
  }

  const onMarkStyle = async (next: string) => {
    const picked = markStyles.find((option) => option.value === next)
    if (picked === undefined) {
      return
    }
    markStyle = picked.value
    await setMarkStyle(picked.value)
  }

  const onIpa = async (next: Shown) => {
    shownIpa = next
    await setShownIpa(next)
  }

  const onLabels = async (next: Shown) => {
    shownLabels = next
    await setShownLabels(next)
  }
</script>

<section class="flex flex-col gap-5">
  <SectionTitle title="Appearance">
    <!-- Where the preview does not fit beside the settings. -->
    <Button variant="outline" size="sm" class="@min-[48rem]:hidden" onclick={() => (previewOpen = true)}>
      <EyeIcon />
      Preview
    </Button>
  </SectionTitle>
  <!-- The preview only fits beside the settings on a wide screen. -->
  <!-- The preview's column is as wide as the preview, so the settings get the rest. -->
  <div class="grid items-start gap-5 @min-[48rem]:grid-cols-[minmax(0,1fr)_minmax(0,21.25rem)]">
    <div class={["flex flex-col divide-y rounded-lg border", !(loaded && orderLoaded) && "invisible"]}>
      <div class="flex flex-wrap items-center justify-between gap-4 p-4">
        <div class="flex flex-col gap-0.5">
          <p class="text-sm font-medium">Theme</p>
          <p class="text-muted-foreground text-sm">Applies to settings and the lookup popover.</p>
        </div>
        <Choice variant="outline" size="sm" value={theme} onPick={(next) => void onTheme(next)}>
          {#each themes as option (option.value)}
            <ToggleGroupItem value={option.value}>
              <option.icon />
              {option.label}
            </ToggleGroupItem>
          {/each}
        </Choice>
      </div>
      {#if underlines}
        <div class="flex flex-wrap items-center justify-between gap-4 p-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm font-medium">Looked-up word</p>
            <p class="text-muted-foreground text-sm">
              How the word is marked on the page while its popover is open.
            </p>
          </div>
          <Choice variant="outline" size="sm" value={markStyle} onPick={(next) => void onMarkStyle(next)}>
            {#each markStyles as option (option.value)}
              <ToggleGroupItem value={option.value}>
                <option.icon />
                {option.label}
              </ToggleGroupItem>
            {/each}
          </Choice>
        </div>
      {/if}
      <ShownSwitch
        id="show-ipa"
        title="Show IPA"
        shown={shownIpa}
        {pairs}
        change={(next) => void onIpa(next)}
      >
        {#snippet description()}
          The phonetic spelling under each word, like <span class="text-foreground">/ˈhɛləʊ/</span> for hello.
        {/snippet}
      </ShownSwitch>
      <ShownSwitch
        id="show-labels"
        title="Show labels"
        shown={shownLabels}
        {pairs}
        change={(next) => void onLabels(next)}
      >
        {#snippet description()}
          The tags beside each word, like <span class="text-foreground">informal</span> or
          <span class="text-foreground">US</span>.
        {/snippet}
      </ShownSwitch>
      <LanguageOrder onload={() => (orderLoaded = true)} />
    </div>
    <!-- Stuck at the height it starts at, so scrolling never moves it: under the header, title and gaps while the
         window scrolls, and under the title and gaps once the section scrolls inside the page's card. -->
    <div class="self-stretch @max-[48rem]:hidden">
      <div class="sticky top-[8.25rem] xl:top-[4.75rem]">
        <PopoverPreview class={["mx-auto", !loaded && "invisible"]} {shownIpa} {shownLabels} {markStyle} />
      </div>
    </div>
  </div>
</section>

<Dialog bind:open={previewOpen}>
  <DialogContent class="grid-cols-[minmax(0,1fr)] p-4 sm:max-w-sm sm:p-6">
    <DialogHeader>
      <DialogTitle>Popover preview</DialogTitle>
    </DialogHeader>
    <PopoverPreview class="mx-auto" {shownIpa} {shownLabels} {markStyle} />
  </DialogContent>
</Dialog>
