/*
 * Bound language rows plus the connect → review → save dialog.
 * `openAdd` / `acceptDraft` / `save` are the three steps; `closeDialog` aborts.
 * `openEdit` runs the same steps against a bound server.
 */
import { ResultAsync } from "neverthrow"
import { acceptedLegal, changedDocuments, creditSources, refreshLabels, type HandshakeOk } from "$lib/dict"
import { isLoopback, leavesDevice } from "$lib/dict/url"
import {
  bindServer,
  contextSending,
  getServerByLang,
  getServerIssues,
  getServers,
  pairsOn,
  removeServer,
  type AcceptedLegal,
  type ContextSending,
  type ServerByLang,
  type Servers,
} from "$lib/storage"
import { Countdown } from "../../controls/countdown.svelte"
import { PUBLIC_SERVER } from "./public-server"
import type { DialogState, ServerRow } from "./types"

export class ServerSetup {
  rows = $state.raw<Array<ServerRow>>([])
  /** Set once the first `load` is in, so an empty `rows` means no servers rather than not read yet. */
  loaded = $state(false)
  servers = $state.raw<Servers>({})
  serverByLang = $state.raw<ServerByLang>({})
  dialogState = $state<DialogState>("closed")
  draft = $state.raw<HandshakeOk | null>(null)
  selected = $state<Record<string, boolean>>({})
  context = $state<ContextSending>("unblocked")
  /** Whether the review asks for `context`. Once it was asked for this key, it is changed under Privacy. */
  asksContext = $state(false)
  /** Set when the draft's server is bound and its choice stays, which another tab may have changed by the save. */
  #keepsContext = false
  genericError = $state("")
  removeTarget = $state.raw<ServerRow | null>(null)
  removing = $state(false)
  removeError = $state("")
  /** Set while the add dialog reconnects to a bound server to change its languages. */
  editUrl = $state<string | undefined>(undefined)
  /** The policies the user last accepted for the draft's server. Unset when it is not bound yet. */
  accepted = $state.raw<AcceptedLegal | null | undefined>(undefined)
  /** Holds back saving a server without policies. */
  legalLock = new Countdown()
  /** The user ticked that they understand what the server gets. */
  privacyUnderstood = $state(false)

  saving = $derived(this.dialogState === "saving")
  /** The draft runs on this computer, so it is the user's own. */
  isLocal = $derived(this.draft !== null && isLoopback(this.draft.url))
  /** The draft has no privacy policy or terms, so it is for testing only. */
  testingOnly = $derived(this.draft !== null && this.draft.meta.legal === undefined && !this.isLocal)
  /** Policies the draft changed since the user accepted them. Saving accepts them. */
  changedDocuments = $derived(
    this.draft === null ? [] : changedDocuments(this.accepted, this.draft.meta.legal),
  )
  isEditing = $derived(this.editUrl !== undefined)
  /** Offered while it is not bound. */
  offersPublic = $derived(!(PUBLIC_SERVER.url in this.servers))
  /** Saving binds a server that is not stored yet, rather than updating one. */
  isNew = $derived(
    this.draft !== null &&
      !(this.draft.url in this.servers) &&
      !(this.draft.movedFrom !== undefined && this.draft.movedFrom in this.servers),
  )

  /**
   * Adding a server, or accepting its changed policies, waits until the user ticks the privacy box. So does one that
   * nothing was accepted for, like one that moved off this computer. One on it has nothing to agree to, as the user
   * runs it.
   */
  needsPrivacyTick = $derived(
    !this.isLocal && (this.isNew || this.accepted === undefined || this.changedDocuments.length > 0),
  )
  privacyReady = $derived(!this.needsPrivacyTick || this.privacyUnderstood)

  selectedLanguages = $derived(
    Object.entries(this.selected)
      .filter(([, on]) => on)
      .map(([lang]) => lang),
  )
  /** A bound server may keep no languages, so accepting its new key never forces a choice. */
  canSave = $derived(
    this.selectedLanguages.length > 0 ||
      (this.draft !== null &&
        (this.draft.url in this.servers ||
          (this.draft.movedFrom !== undefined && this.draft.movedFrom in this.servers))),
  )
  allSelected = $derived(
    this.draft !== null &&
      this.draft.meta.languages.length > 0 &&
      this.draft.meta.languages.every((lang) => this.selected[lang]),
  )
  /** Languages mapped to this server that it no longer lists. Saving unmaps them. */
  droppedLanguages = $derived.by(() => {
    const draft = this.draft
    if (draft === null) {
      return []
    }
    return Object.entries(this.serverByLang)
      .filter(
        ([lang, urls]) =>
          urls.some((url) => this.#belongsToDraft(url, draft)) && !draft.meta.languages.includes(lang),
      )
      .map(([lang]) => lang)
  })

  #belongsToDraft = (url: string, draft: HandshakeOk): boolean => url === draft.url || url === draft.movedFrom

  /** Names of the other servers `lang` is mapped to. Saving it ticked adds the draft next to them. */
  ownersElsewhere = (lang: string): Array<string> => {
    const draft = this.draft
    if (draft === null) {
      return []
    }
    return (this.serverByLang[lang] ?? [])
      .filter((url) => !this.#belongsToDraft(url, draft))
      .map((url) => this.servers[url]?.name ?? url)
  }

  /** The languages of `row` that no other server has, whose lookups stop when it goes. */
  onlyOn = (row: ServerRow): Array<string> =>
    row.languages.filter((lang) => (this.serverByLang[lang] ?? []).every((url) => url === row.url))

  selectAll = (on: boolean) => {
    this.selected = Object.fromEntries((this.draft?.meta.languages ?? []).map((lang) => [lang, on]))
  }

  load = async () => {
    const [servers, nextServerByLang, issues] = await Promise.all([
      getServers(),
      getServerByLang(),
      getServerIssues(),
    ])
    this.servers = servers
    this.serverByLang = nextServerByLang
    const edited = servers[this.draft?.url ?? ""] ?? servers[this.draft?.movedFrom ?? ""]
    if (this.#keepsContext && edited !== undefined && edited.key === this.draft?.key) {
      // Another tab can change the choice and then remove the server, and the save has to bring back the last one.
      this.context = contextSending(edited)
    }
    this.rows = Object.values(servers).map((server) => {
      const languages = pairsOn(nextServerByLang, server.url)
      return {
        url: server.url,
        name: server.name,
        languages,
        offered: server.languages,
        unoffered: languages.filter((lang) => !server.languages.includes(lang)),
        issue: issues[server.url]?.kind,
        unreviewed: server.legal === undefined,
        testing: server.legal === null && !isLoopback(server.url),
        local: isLoopback(server.url),
        context: server.features?.includes("context") === true ? contextSending(server) : undefined,
        sources: server.sources ?? [],
      }
    })
    this.loaded = true
  }

  /** Reload when the startup check or another tab changes servers. Returns the unsubscribe. */
  watch = (): (() => void) => {
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (
        area === "local" &&
        ("servers" in changes || "serverByLang" in changes || "serverIssues" in changes)
      ) {
        void this.load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  }

  askRemove = (row: ServerRow) => {
    this.removeError = ""
    this.removeTarget = row
  }

  cancelRemove = () => {
    if (!this.removing) {
      this.removeTarget = null
    }
  }

  confirmRemove = async () => {
    if (this.removeTarget === null) {
      return
    }
    this.removing = true
    const result = await removeServer(this.removeTarget.url).andThen(() =>
      ResultAsync.fromPromise(this.load(), (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
      ),
    )
    this.removing = false
    // The last error stays up while this try runs.
    this.removeError = ""
    if (result.isErr()) {
      this.removeError = result.error.message
      return
    }
    this.removeTarget = null
  }

  resetDialog = () => {
    this.legalLock.stop()
    this.privacyUnderstood = false
    this.accepted = undefined
    this.editUrl = undefined
    this.draft = null
    this.selected = {}
    this.genericError = ""
    this.dialogState = "closed"
  }

  openAdd = () => {
    this.editUrl = undefined
    this.draft = null
    this.selected = {}
    this.genericError = ""
    this.dialogState = "add-open"
  }

  /** Reconnect first, so the review lists what the server offers now. */
  openEdit = (row: ServerRow) => {
    this.openAdd()
    this.editUrl = row.url
  }

  acceptDraft = (result: HandshakeOk) => {
    if (this.dialogState !== "add-open") {
      return
    }
    this.draft = result
    this.privacyUnderstood = false
    const bound = this.servers[result.url] ?? this.servers[result.movedFrom ?? ""]
    const takesContext = result.meta.features.includes("context")
    const sameKey = bound?.key === result.key
    const local = isLoopback(result.url)
    // What was fine for a server on this computer is asked again once it is somewhere else. A check that found the move
    // stored the new address already, with nothing accepted.
    const from = this.servers[result.movedFrom ?? ""]
    const left =
      (from !== undefined && leavesDevice(from.url, result.url)) ||
      (bound !== undefined && bound.legal === undefined && !local)
    const before = bound === undefined ? "unblocked" : contextSending(bound)
    // Trust does not carry over, and nothing is sent that the user did not pick again.
    const chosen = left && before === "all" ? "none" : before
    // One that does not take sentences yet is not asked about, so it gets none if it starts to.
    this.context = local && !sameKey ? "all" : !takesContext && !sameKey ? "none" : chosen
    this.accepted = left ? undefined : bound?.legal
    // A testing server the user already accepted does not warn again.
    const warns = result.meta.legal === undefined && !local && this.accepted !== null
    this.asksContext =
      takesContext && (warns || left || !sameKey || bound?.features?.includes("context") !== true)
    this.#keepsContext = sameKey && !warns && !left && !this.asksContext
    if (warns) {
      this.legalLock.start()
      // Without policies, sentences go only once the user turns them on in this warning.
      this.context = "none"
    }
    this.selected = Object.fromEntries(
      result.meta.languages.map((lang) => [
        lang,
        (this.serverByLang[lang] ?? []).some((url) => this.#belongsToDraft(url, result)),
      ]),
    )
    this.dialogState = "review-open"
  }

  /** Back from review to the connect step, keeping the typed address. */
  backToConnect = () => {
    if (this.dialogState === "review-open") {
      this.legalLock.stop()
      this.accepted = undefined
      this.draft = null
      this.selected = {}
      this.genericError = ""
      this.dialogState = "add-open"
    }
  }

  closeDialog = () => {
    if (this.dialogState !== "closed") {
      this.resetDialog()
    }
  }

  save = async () => {
    if (this.draft === null || !this.canSave || !this.privacyReady || this.legalLock.locked) {
      return
    }
    this.dialogState = "saving"
    const result = await bindServer(
      {
        url: this.draft.url,
        key: this.draft.key,
        name: this.draft.meta.name,
        languages: this.draft.meta.languages,
        verificationUrls: this.draft.meta.verification_urls,
        features: this.draft.meta.features,
        context: this.context,
        legal: acceptedLegal(this.draft.meta.legal),
        sources: creditSources(this.draft.meta.sources),
        ...(this.draft.meta.report_url === undefined ? {} : { reportUrl: this.draft.meta.report_url }),
      },
      this.selectedLanguages,
      this.draft.movedFrom,
      this.#keepsContext,
    ).andThen(() =>
      ResultAsync.fromPromise(this.load(), (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
      ),
    )
    if (this.dialogState !== "saving") {
      return
    }
    // The last error stays up while this try runs.
    this.genericError = ""
    if (result.isErr()) {
      this.dialogState = "review-open"
      this.genericError = result.error.message
      return
    }
    // Saving can start a new pair, which needs its explanations. Lookups do not wait for them.
    const url = this.draft.url
    void refreshLabels(url).mapErr((error) => console.warn("Could not fetch label explanations", url, error))
    this.resetDialog()
  }
}
