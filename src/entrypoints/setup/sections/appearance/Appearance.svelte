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
  import { Label } from "$lib/components/ui/label"
  import { Switch } from "$lib/components/ui/switch"
  import { ToggleGroupItem } from "$lib/components/ui/toggle-group"
  import {
    getMarkStyle,
    getShownIpa,
    getShownLabels,
    getTextScale,
    getTheme,
    getWordMarks,
    setMarkStyle,
    setIpaIn,
    setLabelsIn,
    setShowIpa,
    setShowLabels,
    SHOWN_KEYS,
    setTextScale,
    setTheme,
    setWordMarks,
    TEXT_SCALES,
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
  let wordMarks = $state(true)
  let textScale = $state(1)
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

  /** Counts the reads of the IPA and labels settings, so an older one that lands late is dropped. */
  let shownReads = 0

  const loadShown = async () => {
    const read = ++shownReads
    const [ipa, labels] = await Promise.all([getShownIpa(), getShownLabels()])
    if (read === shownReads) {
      shownIpa = ipa
      shownLabels = labels
    }
  }

  onMount(() => {
    void (async () => {
      const [storedTheme, storedMark, storedWordMarks, storedScale, drawsUnderline] = await Promise.all([
        getTheme(),
        getMarkStyle(),
        getWordMarks(),
        getTextScale(),
        canUnderline(),
        loadPairs(),
        loadShown(),
      ])
      theme = storedTheme
      markStyle = storedMark
      wordMarks = storedWordMarks
      textScale = storedScale
      underlines = drawsUnderline
      loaded = true
    })()
    // Adding a server or a language changes the pairs, from this tab or another.
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area !== "local") {
        return
      }
      if (LANGUAGE_KEYS.some((key) => key in changes)) {
        void loadPairs()
      }
      // Also from another tab, so this one does not show a stale switch or menu.
      if (SHOWN_KEYS.some((key) => key in changes)) {
        void loadShown()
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

  const onWordMarks = async (on: boolean) => {
    wordMarks = on
    await setWordMarks(on)
  }

  const onTextScale = async (next: string) => {
    textScale = Number(next)
    await setTextScale(textScale)
  }

  /** `shown` with `pair` turned on or off, as the page shows it before storage has it. */
  const turnedIn = (shown: Shown, pair: LanguagePair, on: boolean): Shown => {
    const others = shown.off.filter((other) => other !== pair)
    return { ...shown, off: on ? others : [...others, pair] }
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
      <div class="flex flex-wrap items-center justify-between gap-4 p-4">
        <div class="flex flex-col gap-0.5">
          <p class="text-sm font-medium">Text size</p>
          <p class="text-muted-foreground text-sm">How large the lookup popover is on pages.</p>
        </div>
        <Choice
          variant="outline"
          size="sm"
          value={String(textScale)}
          onPick={(next) => void onTextScale(next)}
        >
          {#each TEXT_SCALES as scale (scale)}
            <ToggleGroupItem value={String(scale)}>{Math.round(scale * 100)}%</ToggleGroupItem>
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
      <div class="flex items-center justify-between gap-4 p-4">
        <div class="flex flex-col gap-0.5">
          <Label for="word-marks">Accents on the page</Label>
          <p class="text-muted-foreground text-sm">
            A looked-up word keeps its stress or vowel marks until the page is reloaded, like
            <!-- The page's font draws the accent past its letter. -->
            <span class="text-foreground font-[Arial,sans-serif]">руки́</span> for руки.
          </p>
        </div>
        <Switch id="word-marks" checked={wordMarks} onCheckedChange={(on) => void onWordMarks(on)} />
      </div>
      <ShownSwitch
        id="show-ipa"
        title="Show IPA"
        shown={shownIpa}
        {pairs}
        toggle={(on) => {
          shownIpa = { ...shownIpa, on }
          void setShowIpa(on)
        }}
        toggleIn={(pair, on) => {
          shownIpa = turnedIn(shownIpa, pair, on)
          void setIpaIn(pair, on)
        }}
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
        toggle={(on) => {
          shownLabels = { ...shownLabels, on }
          void setShowLabels(on)
        }}
        toggleIn={(pair, on) => {
          shownLabels = turnedIn(shownLabels, pair, on)
          void setLabelsIn(pair, on)
        }}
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
        <PopoverPreview
          class={["mx-auto", !loaded && "invisible"]}
          {shownIpa}
          {shownLabels}
          {markStyle}
          {textScale}
        />
      </div>
    </div>
  </div>
</section>

<Dialog bind:open={previewOpen}>
  <DialogContent class="grid-cols-[minmax(0,1fr)] p-4 sm:max-w-sm sm:p-6">
    <DialogHeader>
      <DialogTitle>Popover preview</DialogTitle>
    </DialogHeader>
    <PopoverPreview class="mx-auto" {shownIpa} {shownLabels} {markStyle} {textScale} />
  </DialogContent>
</Dialog>
