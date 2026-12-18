<script lang="ts">
  import { onMount } from "svelte"
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert"
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check"
  import LoaderIcon from "@lucide/svelte/icons/loader-circle"
  import LockOpenIcon from "@lucide/svelte/icons/lock-open"
  import { Alert, AlertTitle } from "$lib/components/ui/alert"
  import { Button } from "$lib/components/ui/button"
  import { Input } from "$lib/components/ui/input"
  import { Label } from "$lib/components/ui/label"
  import { Switch } from "$lib/components/ui/switch"
  import { languageName } from "$lib/languages"
  import {
    AI_KEYS,
    ANKI_KEYS,
    DEFAULT_PROMPT_WORDS,
    MAX_PROMPT_WORDS,
    getAiAskReport,
    getAiPromptWords,
    setAiAskReport,
    setAiPromptWords,
    deckFor,
    isSeedKey,
    getAnkiDecks,
    getAnkiEnabled,
    getAnkiTarget,
    getSeeds,
    getLanguageOrder,
    getServerByLang,
    routesOf,
    setAnkiDeck,
    setAnkiEnabled,
    setAnkiUrl,
    type AnkiDecks,
    type SourceLanguage,
  } from "$lib/storage"
  import { Countdown } from "../../controls/countdown.svelte"
  import SectionTitle from "../../layout/SectionTitle.svelte"
  import { ankiErrorText, DEFAULT_ANKI_URL } from "$lib/anki/connect"
  import { ankiAddress, isPlainRemote } from "./address"
  import { AnkiConnection } from "./connection.svelte"
  import DeckPicker from "./DeckPicker.svelte"
  import { sourceLanguages } from "$lib/languages"

  const connection = new AnkiConnection()
  /** Unset until storage answers, so the switch does not flip after showing. */
  let enabled = $state<boolean>()
  /** The decks the user picked, by language. */
  let chosen = $state.raw<AnkiDecks>({})
  let languages = $state.raw<Array<SourceLanguage>>([])
  let keptCount = $state(0)
  /** Words in one AI prompt, as typed, and as stored. */
  let promptWords = $state(String(DEFAULT_PROMPT_WORDS))
  let savedPromptWords = String(DEFAULT_PROMPT_WORDS)
  let askReport = $state(true)
  let key = $state("")
  /** The address as typed, and the one stored, which Anki is asked at. */
  let address = $state("")
  let savedAddress = $state<string>()
  let addressInvalid = $state(false)
  /** An address typed but not yet saved. What Anki said is about the saved one, so it hides meanwhile. */
  const editing = $derived(savedAddress !== undefined && address !== savedAddress)
  /** The address asking for a key it would get unencrypted. The key box stays locked a moment, so this is read. */
  const keyInClear = $derived(
    connection.status.kind === "key" && isPlainRemote(connection.status.url)
      ? connection.status.url
      : undefined,
  )
  const keyLock = new Countdown()
  /** The address the key box is for. A key typed for one is not meant for the next. */
  const askedBy = $derived(connection.status.kind === "key" ? connection.status.url : undefined)

  $effect(() => {
    void askedBy
    key = ""
  })

  $effect(() => {
    if (keyInClear !== undefined) {
      keyLock.start()
    }
    return keyLock.stop
  })

  const decks = $derived(connection.status.kind === "connected" ? connection.status.decks : [])

  const load = async () => {
    const [on, target, picked, serverByLang, order, seeds, words, ask] = await Promise.all([
      getAnkiEnabled(),
      getAnkiTarget(),
      getAnkiDecks(),
      getServerByLang(),
      getLanguageOrder(),
      getSeeds(),
      getAiPromptWords(),
      getAiAskReport(),
    ])
    enabled = on
    // Leaves alone a number still being typed here.
    if (String(promptWords) === savedPromptWords) {
      promptWords = String(words)
    }
    savedPromptWords = String(words)
    askReport = ask
    keptCount = seeds.length
    chosen = picked
    languages = sourceLanguages(routesOf(serverByLang), order)
    if (target.url !== savedAddress) {
      // Leaves alone an address still being typed here.
      if (address === (savedAddress ?? "")) {
        address = target.url
      }
      savedAddress = target.url
      void connection.check()
    }
  }

  onMount(() => {
    void load()
    // Another settings tab, or binding a server, changes what is listed.
    const keys = [...ANKI_KEYS, ...AI_KEYS, "serverByLang", "languageOrder"]
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && Object.keys(changes).some((name) => keys.includes(name) || isSeedKey(name))) {
        void load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  })

  const toggle = async (checked: boolean) => {
    enabled = checked
    await setAnkiEnabled(checked)
  }

  /** Out of range or not a number goes back to the default. */
  const savePromptWords = async () => {
    const words = Number(promptWords)
    const valid = Number.isInteger(words) && words >= 1 && words <= MAX_PROMPT_WORDS
    promptWords = String(valid ? words : DEFAULT_PROMPT_WORDS)
    savedPromptWords = promptWords
    await setAiPromptWords(valid ? words : DEFAULT_PROMPT_WORDS)
  }

  const saveAddress = async () => {
    const url = ankiAddress(address)
    addressInvalid = url === undefined
    if (url === undefined) {
      return
    }
    address = url
    if (url === savedAddress) {
      return
    }
    savedAddress = url
    await setAnkiUrl(url === DEFAULT_ANKI_URL ? undefined : url)
    await connection.connect()
  }

  const submitAddress = (event: SubmitEvent) => {
    event.preventDefault()
    void saveAddress()
  }

  const submitKey = (event: SubmitEvent) => {
    event.preventDefault()
    void connection.connect(key)
  }
</script>

<section class="flex max-w-2xl flex-col gap-5">
  <SectionTitle title="Anki">
    {#if enabled && keptCount > 0}
      <Button href="/review.html" target="_blank" variant="outline" size="sm">
        Review {keptCount} kept {keptCount === 1 ? "word" : "words"}
      </Button>
    {/if}
  </SectionTitle>
  <div class={["flex flex-col divide-y rounded-lg border", enabled === undefined && "invisible"]}>
    <div class="flex items-center justify-between gap-4 p-4">
      <div class="flex flex-col gap-0.5">
        <Label for="anki-enabled">Add words to Anki</Label>
        <p class="text-muted-foreground text-sm">
          Keep a word with its sentence from the popover, then pick its meanings and send it to Anki as a
          card.
        </p>
      </div>
      <Switch
        id="anki-enabled"
        checked={enabled ?? false}
        onCheckedChange={(checked) => void toggle(checked)}
      />
    </div>
    <form class="flex flex-col gap-3 p-4" onsubmit={submitAddress}>
      <div class="flex flex-col gap-0.5">
        <Label for="anki-address">Address</Label>
        <p class="text-muted-foreground text-sm">Change it if Anki runs on another port or computer.</p>
      </div>
      <Input
        id="anki-address"
        bind:value={address}
        inputmode="url"
        spellcheck="false"
        autocomplete="off"
        placeholder={DEFAULT_ANKI_URL}
        aria-invalid={addressInvalid || undefined}
        aria-describedby={addressInvalid ? "anki-address-error" : undefined}
        onchange={() => void saveAddress()}
        oninput={() => (addressInvalid = false)}
      />
      {#if addressInvalid}
        <p id="anki-address-error" class="text-destructive text-sm">
          Not an address. Type one like {DEFAULT_ANKI_URL}.
        </p>
      {/if}
    </form>
    <div class="flex flex-col gap-3 p-4">
      <div class="flex items-center gap-3" role="status">
        {#if editing}
          <p class="text-muted-foreground flex-1 text-sm">Connect to use this address.</p>
        {:else if connection.status.kind === "checking"}
          <LoaderIcon class="text-muted-foreground size-4 shrink-0 animate-spin" />
          <p class="text-muted-foreground flex-1 text-sm">Looking for Anki…</p>
        {:else if connection.status.kind === "connected"}
          <CircleCheckIcon class="text-link size-4 shrink-0" />
          <p class="flex-1 text-sm">Connected to Anki</p>
        {:else}
          <CircleAlertIcon class="text-destructive size-4 shrink-0" />
          <p class="flex-1 text-sm">
            {connection.status.kind === "key"
              ? "AnkiConnect asks for its API key."
              : ankiErrorText(connection.status.error)}
          </p>
        {/if}
        {#if editing}
          <Button variant="outline" size="sm" onclick={() => void saveAddress()}>Connect</Button>
        {:else if connection.status.kind !== "key"}
          <Button
            variant="outline"
            size="sm"
            disabled={connection.busy || connection.status.kind === "checking"}
            onclick={() => void connection.connect()}
          >
            {connection.status.kind === "connected" ? "Check again" : "Connect"}
          </Button>
        {/if}
      </div>
      {#if connection.status.kind === "key" && !editing}
        {#if keyInClear !== undefined}
          <Alert variant="warning">
            <LockOpenIcon />
            <AlertTitle>The API key goes to this address unencrypted.</AlertTitle>
          </Alert>
        {/if}
        <form class="flex gap-2" onsubmit={submitKey}>
          <Input
            bind:value={key}
            type="password"
            placeholder="API key"
            aria-label="AnkiConnect API key"
            disabled={keyLock.locked}
          />
          <Button type="submit" variant="outline" disabled={connection.busy || keyLock.locked}>
            Connect{keyLock.locked ? ` (${keyLock.seconds})` : ""}
          </Button>
        </form>
      {/if}
    </div>
  </div>

  {#if enabled}
    <div class="flex flex-col gap-2">
      <h2 class="text-muted-foreground text-sm font-medium">Languages</h2>
      {#if languages.length === 0}
        <p class="text-muted-foreground text-sm">Add a dictionary server to pick decks for its languages.</p>
      {:else}
        <ul class="flex flex-col divide-y rounded-lg border">
          {#each languages as language (language)}
            {@const name = languageName(language)}
            <li
              class="grid items-center gap-x-4 gap-y-2 px-4 py-3 @min-[32rem]:grid-cols-[8rem_minmax(0,1fr)]"
            >
              <span class="text-sm font-medium">{name}</span>
              <DeckPicker
                {decks}
                deck={deckFor(chosen, language)}
                label="Deck for {name}"
                pick={(deck) => void setAnkiDeck(language, deck)}
              />
            </li>
          {/each}
        </ul>
      {/if}
    </div>
    <div class="flex flex-col gap-2">
      <h2 class="text-muted-foreground text-sm font-medium">Sorting with AI</h2>
      <div class="flex flex-col divide-y rounded-lg border">
        <div class="flex items-center justify-between gap-4 p-4">
          <div class="flex flex-col gap-0.5">
            <Label for="ai-prompt-words">Words per prompt</Label>
            <p class="text-muted-foreground text-sm">Fewer if the AI's answers get cut off.</p>
          </div>
          <Input
            id="ai-prompt-words"
            type="number"
            min="1"
            max={MAX_PROMPT_WORDS}
            class="w-24"
            bind:value={promptWords}
            onchange={() => void savePromptWords()}
          />
        </div>
        <div class="flex items-center justify-between gap-4 p-4">
          <div class="flex flex-col gap-0.5">
            <Label for="ai-ask-report">Ask to report the dictionary's mistakes</Label>
            <p class="text-muted-foreground text-sm">
              When you send a card on a word the AI found in place of the one the dictionary gave, offer to
              tell the dictionary's server.
            </p>
          </div>
          <Switch
            id="ai-ask-report"
            checked={askReport}
            onCheckedChange={(checked) => {
              askReport = checked
              void setAiAskReport(checked)
            }}
          />
        </div>
      </div>
    </div>
  {/if}
</section>
