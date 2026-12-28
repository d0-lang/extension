/**
 * Bound servers, which servers answer each language, and unresolved server issues.
 * `bindServer` writes one server record and maps the selected language pairs onto it.
 */
import { ResultAsync } from "neverthrow"
import { isLoopback, leavesDevice } from "../dict/url"
import { toError } from "../errors"
import { getServerLabels, type ServerLabels } from "./labels"
import { getChipNames, getLanguageOrder, type ChipNames } from "./languages"
import { updateServers } from "./lock"
import { pairsOn, parseRoute, routeKey } from "./routes"

/** Language pair advertised by a dictionary server, e.g. `de_en`. */
export type LanguagePair = string

export type BoundServer = {
  url: string
  /** Ed25519 public key from `/v1/get-key` (base64). */
  key: string
  name: string
  languages: Array<LanguagePair>
  verificationUrls: Array<string>
  /** Protocol features from the last verified meta. Missing on records stored before features were kept. */
  features?: Array<string>
  /** Whose sentences it gets, if it lists the `context` feature. Missing on records stored before it was asked. */
  context?: ContextSending
  /** Set while it does not list `context` but did before, so `context` counts again once it does. */
  tookContext?: boolean
  /**
   * The policies the user last accepted. `null` is a server without them, accepted for testing.
   * Missing on records stored before policies were read.
   */
  legal?: AcceptedLegal | null
  /** Whose material the answers are built from, from the last verified meta. Missing on records stored before sources were read. */
  sources?: Array<CreditSource>
  /** Where to report a wrong or missing answer, from the last verified meta. Unset when the server has none. */
  reportUrl?: string
}

/** A source the server credits. `languages` unset means every pair. */
export type CreditSource = {
  name: string
  url: string
  license?: string
  licenseUrl?: string
  languages?: Array<LanguagePair>
}

/** Links and hashes of a server's privacy policy and terms of service, as the user accepted them. */
export type AcceptedLegal = { privacyLink: string; privacyHash: string; tosLink: string; tosHash: string }

/** Policies a server changed to, waiting for the user, with the server's own summaries of the change. */
export type PendingLegal = AcceptedLegal & { privacyChange?: string; tosChange?: string }

/** Which sites a server gets the sentence around the word from. `unblocked` is every one but the private places. */
export type ContextSending = "all" | "unblocked" | "none"

/** What a server was set to, with the default for servers bound before it was asked. */
export const contextSending = (server: BoundServer): ContextSending => server.context ?? "unblocked"

/**
 * Whether `server` is trusted with private places: it is set to get sentences from everywhere. The choice counts while
 * the server does not list `context` too, so its private words do not go to others meanwhile.
 */
export const isTrusted = (server: BoundServer): boolean => contextSending(server) === "all"

/** The trusted servers with a language mapped to them. While there are any, private words can stay with them. */
export const trustedServers = (servers: Servers, serverByLang: ServerByLang): Array<BoundServer> =>
  Object.values(servers).filter((server) => isTrusted(server) && pairsOn(serverByLang, server.url).length > 0)

/** The servers in `servers` that take sentences and answer a language now, so their choice decides what is sent. */
export const sentenceServers = (servers: Servers, serverByLang: ServerByLang): Array<BoundServer> =>
  Object.values(servers).filter(
    ({ url, features, languages }) =>
      features?.includes("context") === true &&
      pairsOn(serverByLang, url).some((lang) => languages.includes(lang)),
  )

/** The bound server URLs for each language pair, in the order they were added. */
export type ServerByLang = Record<LanguagePair, Array<string>>
/** Normalized server URL → bound record. Key matches `BoundServer.url`. */
export type Servers = Record<string, BoundServer>

/**
 * A check that needs the user: the key changed, the signature failed, or the policies changed.
 * The old key and data stay until then, and lookups to the server pause.
 * `pending` are the changed policies, unset when the server dropped them or the issue predates it.
 */
export type ServerIssue = { kind: "identity" | "broken" } | { kind: "legal"; pending?: PendingLegal }
/** Server URL → its unresolved issue. */
export type ServerIssues = Record<string, ServerIssue>

const empty = {
  servers: {} as Servers,
  serverByLang: {} as ServerByLang,
  serverIssues: {} as ServerIssues,
}

export const getServers = async (): Promise<Servers> => {
  const { servers } = await browser.storage.local.get("servers")
  return servers !== undefined && typeof servers === "object" && !Array.isArray(servers)
    ? (servers as Servers)
    : empty.servers
}

/** Reads a pair stored with a single server, from before a pair could have several, as a list of one. */
export const getServerByLang = async (): Promise<ServerByLang> => {
  const { serverByLang } = await browser.storage.local.get("serverByLang")
  if (
    serverByLang === undefined ||
    serverByLang === null ||
    typeof serverByLang !== "object" ||
    Array.isArray(serverByLang)
  ) {
    return empty.serverByLang
  }
  return Object.fromEntries(
    Object.entries(serverByLang as Record<string, unknown>).flatMap(([lang, urls]) => {
      const listed = (Array.isArray(urls) ? urls : [urls]).filter((url) => typeof url === "string")
      return listed.length === 0 ? [] : [[lang, listed]]
    }),
  )
}

export const getServerIssues = async (): Promise<ServerIssues> => {
  const { serverIssues } = await browser.storage.local.get("serverIssues")
  return serverIssues !== undefined && typeof serverIssues === "object" && !Array.isArray(serverIssues)
    ? (serverIssues as ServerIssues)
    : empty.serverIssues
}

export const setServerIssue = (url: string, issue: ServerIssue): ResultAsync<void, Error> =>
  ResultAsync.fromPromise(
    updateServers(async () => {
      const serverIssues = await getServerIssues()
      await browser.storage.local.set({ serverIssues: { ...serverIssues, [url]: issue } })
    }),
    toError,
  )

/**
 * Sets which sites a server gets sentences from. A server removed meanwhile, or bound again with another key, is left
 * alone.
 */
export const setServerContext = (
  { url, key }: Pick<BoundServer, "url" | "key">,
  context: ContextSending,
): ResultAsync<void, Error> =>
  ResultAsync.fromPromise(
    updateServers(async () => {
      const servers = await getServers()
      const server = servers[url]
      if (server?.key === key) {
        await browser.storage.local.set({ servers: { ...servers, [url]: { ...server, context } } })
      }
    }),
    toError,
  )

/**
 * Record `pending` as the server's accepted policies and clear its issue, if the issue still waits on those policies.
 * Resolves to whether it did.
 */
export const acceptServerLegal = (url: string, pending: PendingLegal): ResultAsync<boolean, Error> =>
  ResultAsync.fromPromise(
    updateServers(async () => {
      const [servers, serverIssues] = await Promise.all([getServers(), getServerIssues()])
      const server = servers[url]
      const issue = serverIssues[url]
      if (
        server === undefined ||
        issue?.kind !== "legal" ||
        issue.pending?.privacyHash !== pending.privacyHash ||
        issue.pending.tosHash !== pending.tosHash
      ) {
        return false
      }
      const { privacyLink, privacyHash, tosLink, tosHash } = pending
      await browser.storage.local.set({
        servers: { ...servers, [url]: { ...server, legal: { privacyLink, privacyHash, tosLink, tosHash } } },
        serverIssues: withoutUrls(serverIssues, [url]),
      })
      return true
    }),
    toError,
  )

const withoutUrls = <T extends ServerIssues | ServerLabels | ChipNames>(
  byUrl: T,
  urls: ReadonlyArray<string | undefined>,
): T => Object.fromEntries(Object.entries(byUrl).filter(([url]) => !urls.includes(url))) as T

export const getStoredServer = async (url: string): Promise<BoundServer | undefined> => {
  const servers = await getServers()
  return servers[url]
}

/** Drops pairs left without a server. */
const compact = (serverByLang: ServerByLang): ServerByLang =>
  Object.fromEntries(Object.entries(serverByLang).filter(([, urls]) => urls.length > 0))

/**
 * Delete the record, with its pinned key, its issue, its label explanations, its footer names, and its place on every
 * language mapped to it.
 */
export const removeServer = (url: string): ResultAsync<void, Error> =>
  ResultAsync.fromPromise(
    updateServers(async () => {
      const [servers, serverByLang, serverIssues, serverLabels, chipNames] = await Promise.all([
        getServers(),
        getServerByLang(),
        getServerIssues(),
        getServerLabels(),
        getChipNames(),
      ])
      const { [url]: _removed, ...nextServers } = servers

      await browser.storage.local.set({
        servers: nextServers,
        serverByLang: compact(
          Object.fromEntries(
            Object.entries(serverByLang).map(([lang, urls]) => [
              lang,
              urls.filter((mapped) => mapped !== url),
            ]),
          ),
        ),
        serverIssues: withoutUrls(serverIssues, [url]),
        serverLabels: withoutUrls(serverLabels, [url]),
        chipNames: withoutUrls(chipNames, [url]),
      })
    }),
    toError,
  )

/**
 * `urls` with `server` in it exactly when `selected`. It keeps its place, or that of `movedFrom`, and is added last
 * otherwise.
 */
const placed = (
  urls: ReadonlyArray<string>,
  server: string,
  selected: boolean,
  movedFrom: string | undefined,
) => {
  const renamed = [...new Set(urls.map((url) => (url === movedFrom ? server : url)))]
  if (!selected) {
    return renamed.filter((url) => url !== server)
  }
  return renamed.includes(server) ? renamed : [...renamed, server]
}

const takesContext = (server: BoundServer): boolean => server.features?.includes("context") === true

/** Writes `server` as `bindServer` describes, with `issue` as its issue if set. Only inside `updateServers`. */
const writeServer = async (
  server: BoundServer,
  selectedLanguages: Array<LanguagePair>,
  movedFrom: string | undefined,
  { issue, keepsContext = false }: { issue?: ServerIssue | undefined; keepsContext?: boolean } = {},
): Promise<void> => {
  const [servers, serverByLang, serverIssues, serverLabels, chipNames, order] = await Promise.all([
    getServers(),
    getServerByLang(),
    getServerIssues(),
    getServerLabels(),
    getChipNames(),
    getLanguageOrder(),
  ])

  const langs = [...new Set([...Object.keys(serverByLang), ...selectedLanguages])]
  const nextServerByLang = compact(
    Object.fromEntries(
      langs.map((lang) => [
        lang,
        placed(serverByLang[lang] ?? [], server.url, selectedLanguages.includes(lang), movedFrom),
      ]),
    ),
  )

  const stored = [servers[server.url], servers[movedFrom ?? ""]].find((one) => one?.key === server.key)
  const context = keepsContext ? (stored?.context ?? server.context) : server.context
  const tookContext =
    !takesContext(server) && stored !== undefined && (takesContext(stored) || stored.tookContext === true)
  const { tookContext: _before, ...record } = server
  const nextServers = {
    ...servers,
    [server.url]: {
      ...record,
      ...(context === undefined ? {} : { context }),
      ...(tookContext ? { tookContext } : {}),
    },
  }
  if (movedFrom !== undefined) {
    delete nextServers[movedFrom]
  }

  const names = { ...chipNames[movedFrom ?? ""], ...chipNames[server.url] }
  const keptNames = Object.fromEntries(
    Object.entries(names).filter(([lang]) => selectedLanguages.includes(lang)),
  )
  const nextChipNames = withoutUrls(chipNames, [server.url, movedFrom])

  await browser.storage.local.set({
    servers: nextServers,
    serverByLang: nextServerByLang,
    serverIssues: {
      ...withoutUrls(serverIssues, [server.url, movedFrom]),
      ...(issue === undefined ? {} : { [server.url]: issue }),
    },
    serverLabels: withoutUrls(serverLabels, [movedFrom]),
    chipNames:
      Object.keys(keptNames).length === 0 ? nextChipNames : { ...nextChipNames, [server.url]: keptNames },
    ...(movedFrom === undefined
      ? {}
      : {
          languageOrder: order.map((key) => {
            const route = parseRoute(key)
            return route?.url === movedFrom ? routeKey({ ...route, url: server.url }) : key
          }),
        }),
  })
}

/**
 * Make `selectedLanguages` the only languages mapped to `server`, next to any other servers they are on, and clear its
 * issue. Footer names of the languages it no longer has go.
 * With `keepsContext`, the choice stored now wins over the one in `server`, unless it was made for another key.
 * `movedFrom` is replaced by `server` in the languages, their order and their names, and its record, issue and label
 * explanations go.
 */
export const bindServer = (
  server: BoundServer,
  selectedLanguages: Array<LanguagePair>,
  movedFrom: string | undefined = undefined,
  keepsContext = false,
): ResultAsync<void, Error> =>
  ResultAsync.fromPromise(
    updateServers(() => writeServer(server, selectedLanguages, movedFrom, { keepsContext })),
    toError,
  )

/**
 * The choice for `next`, going by the one the user made for `bound`. A server that takes sentences for the first time was
 * never asked about, so it gets none until the user turns them on. One on this computer always has a choice, which it
 * also keeps after a move off it, until the user reviews that. One bound before features were stored keeps the default.
 */
const checkedContext = (bound: BoundServer, next: BoundServer): ContextSending | undefined =>
  bound.features !== undefined &&
  !takesContext(bound) &&
  bound.tookContext !== true &&
  takesContext(next) &&
  !isLoopback(bound.url) &&
  !(bound.legal === undefined && isTrusted(bound))
    ? "none"
    : bound.context

/**
 * Save what a check of `checked` found. `update` gets the record as it is now, since the user can accept policies or
 * change settings while the check waits for the server, and returns the new one, with the issue to pause it for if any.
 * Its languages and its sentence choice stay the ones stored now, and a changed URL is a move. When the user has bound
 * the new URL too, `update` runs again on the record there, so the choice and the policies accepted there win, and its
 * languages stay as well.
 * A server that leaves this computer keeps its own record even then. `update` pauses it, and until the user reviews it
 * there, its trust still holds words from private places back from other servers.
 * Resolves to whether it saved: a server removed meanwhile, or bound again with another key, is left alone.
 */
export const saveCheckedServer = (
  checked: Pick<BoundServer, "url" | "key">,
  update: (current: BoundServer) => { server: BoundServer; issue?: ServerIssue | undefined },
): ResultAsync<boolean, Error> =>
  ResultAsync.fromPromise(
    updateServers(async () => {
      const [servers, serverByLang] = await Promise.all([getServers(), getServerByLang()])
      const current = servers[checked.url]
      if (current === undefined || current.key !== checked.key) {
        return false
      }
      const found = update(current)
      const movedFrom = found.server.url === checked.url ? undefined : checked.url
      const stored = movedFrom === undefined ? undefined : servers[found.server.url]
      const there = stored?.key === checked.key ? stored : undefined
      const bound =
        there !== undefined && !leavesDevice(checked.url, there.url)
          ? { ...current, ...there, tookContext: there.tookContext === true }
          : current
      const { server, issue } = bound === current ? found : update(bound)
      await writeServer(
        { ...server, context: checkedContext(bound, server) },
        [...new Set([checked.url, there?.url ?? checked.url].flatMap((url) => pairsOn(serverByLang, url)))],
        movedFrom,
        { issue },
      )
      return true
    }),
    toError,
  )
