import { ResultAsync, err, errAsync, ok, safeTry } from "neverthrow"
import { chipNames } from "../languages"
import {
  contextSending,
  getChipNames,
  getServerByLang,
  getServerIssues,
  getServerLabels,
  getServers,
  getLanguageOrder,
  isTrusted,
  orderRoutes,
  routeKey,
  routesOf,
  trustedServers,
  type ContextSending,
  type CreditSource,
  type PairLabels,
  type Route,
} from "../storage"
import { lookup, type LookupContext } from "./api"
import { fromUnknown, noServerError, type DictError } from "./errors"
import { legalHeader } from "./legal"
import { rankOpenRoutes, type LookupHints } from "./rank"
import type { LookupResult } from "./schemas"

/** A dead server must not hold up the languages after it. */
const FALLBACK_TIMEOUT_MS = 2_000

/** A route as the popover's footer shows it. `name` is what the footer calls it, `serverName` the server's own name. */
export type BoundRoute = Route & { key: string; name: string; serverName: string }

/** `context` is `none` when the server does not list the `context` feature. `legal` is its `X-Legal` header. */
type Target = BoundRoute & {
  context: ContextSending
  trusted: boolean
  legal: string | undefined
  sources: Array<CreditSource>
  labels: PairLabels
}

/**
 * `lang` is the language that returned `entries`, and `server` the URL that answered. Both unset when none did.
 * `sources` are the ones the answering server's stored metadata lists, which decide the links shown.
 * `labels` are the explanations it last sent for `lang`.
 */
export type LookupOutcome = {
  lang: string | undefined
  server: string | undefined
  sources: Array<CreditSource>
  labels: PairLabels
} & LookupResult

/** Whether the user has changed policies to review for the server at a URL, asked when it refuses a lookup over them. */
type HasReview = (url: string) => Promise<boolean>

/**
 * `paused` are bound routes whose server has an issue the user has not resolved.
 * `trusts` is whether any server is trusted with private places, paused or not.
 */
type Targets = { targets: Array<Target>; paused: Array<BoundRoute>; trusts: boolean }

// A pair its server stopped listing cannot answer. The rest come in the order the user put them in, and are numbered
// with the paused ones in their place, so a pause does not rename the others.
const loadTargets = (): ResultAsync<Targets, DictError> =>
  ResultAsync.fromPromise(
    Promise.all([
      getServers(),
      getServerByLang(),
      getServerIssues(),
      getServerLabels(),
      getLanguageOrder(),
      getChipNames(),
    ]),
    fromUnknown,
  ).map(([servers, serverByLang, issues, serverLabels, order, names]) => {
    const offered = orderRoutes(
      routesOf(serverByLang).filter(({ lang, url }) => servers[url]?.languages.includes(lang)),
      order,
    )
    const named = chipNames(offered, names)
    const bound = offered.map((route): BoundRoute => ({
      ...route,
      key: routeKey(route),
      name: named.get(routeKey(route)) ?? route.lang,
      serverName: servers[route.url]?.name ?? route.url,
    }))
    const isPaused = ({ url }: Route) => issues[url] !== undefined
    return {
      targets: bound
        .filter((route) => !isPaused(route))
        .map((route) => {
          const server = servers[route.url]
          return {
            ...route,
            context: server?.features?.includes("context") === true ? contextSending(server) : "none",
            trusted: server !== undefined && isTrusted(server),
            legal: legalHeader(server?.legal),
            sources: server?.sources ?? [],
            labels: serverLabels[route.url]?.[route.lang] ?? {},
          }
        }),
      paused: bound.filter(isPaused),
      trusts: trustedServers(servers, serverByLang).length > 0,
    }
  })

const sendsContext = (sending: ContextSending, isPrivate: boolean): boolean =>
  sending === "all" || (sending === "unblocked" && !isPrivate)

/**
 * First target with entries. A failure only surfaces if no target answered at all.
 * A server that refused over changed policies stops the walk there when `hasReview`, since the user is asked about them
 * before any other answer. Without anything to ask, it is a failure like any other.
 * `firstFailure` and `sawMiss` are used for recursion only.
 */
const tryTargets = (
  word: string,
  context: LookupContext | undefined,
  isPrivate: boolean,
  hasReview: HasReview,
  targets: ReadonlyArray<Target>,
  firstFailure: DictError | undefined = undefined,
  sawMiss: boolean = false,
): ResultAsync<LookupOutcome, DictError> =>
  safeTry(async function* () {
    const [target, ...rest] = targets
    if (target === undefined) {
      return firstFailure !== undefined && !sawMiss
        ? err(firstFailure)
        : ok({ lang: undefined, server: undefined, sources: [], labels: {}, entries: [] })
    }
    const result = await lookup(
      target.url,
      word,
      target.lang,
      sendsContext(target.context, isPrivate) ? context : undefined,
      target.legal,
      ...(rest.length > 0 ? [FALLBACK_TIMEOUT_MS] : []),
    )
    if (result.isErr() && result.error.kind === "legal-changed" && (await hasReview(target.url))) {
      return err(result.error)
    }
    if (result.isOk() && result.value.entries.length > 0) {
      return ok({
        lang: target.lang,
        server: target.url,
        sources: target.sources,
        labels: target.labels,
        ...result.value,
      })
    }
    return ok(
      yield* result.isOk()
        ? tryTargets(word, context, isPrivate, hasReview, rest, firstFailure, true)
        : tryTargets(word, context, isPrivate, hasReview, rest, firstFailure ?? result.error, sawMiss),
    )
  })

/** A target without what only the lookup needs, as replies carry it. */
const boundRoute = ({ lang, url, key, name, serverName }: Target): BoundRoute => ({
  lang,
  url,
  key,
  name,
  serverName,
})

/**
 * Routes a lookup can ask now as `languages`, and the `paused` ones it skips until the user resolves their server's
 * issue. Both in the user's order.
 */
export const boundLanguages = (): ResultAsync<
  { languages: Array<BoundRoute>; paused: Array<BoundRoute> },
  DictError
> => loadTargets().map(({ targets, paused }) => ({ languages: targets.map(boundRoute), paused }))

/** The routes of one lookup, read once, so what a reply says of them is what the lookup went by. */
export type LookupPlan = {
  languages: Array<BoundRoute>
  paused: Array<BoundRoute>
  /** Keys of the `languages` this word goes to only when the user picks one for it. */
  held: Array<string>
  /** The ones to ask, in order. */
  targets: Array<Target>
}

/**
 * Ranks the bound routes for `word` by `hints`, without the ones whose server has an issue the user has not resolved.
 * With `trustedOnly` and a trusted server, the others are held back like paused ones, even when no trusted server has
 * the word's language or can be reached.
 */
export const planLookup = (
  word: string,
  hints: LookupHints,
  trustedOnly: boolean,
): ResultAsync<LookupPlan, DictError> =>
  loadTargets().map(({ targets, paused, trusts }) => {
    const held = trustedOnly && trusts ? targets.filter(({ trusted }) => !trusted) : []
    // Any other pick was made before the place was private, or for an earlier word.
    const picked = hints.release === true ? held.filter(({ key }) => key === hints.pinned) : []
    return {
      languages: targets.map(boundRoute),
      paused,
      held: held.map(({ key }) => key),
      targets:
        picked.length > 0
          ? picked
          : rankOpenRoutes(
              word,
              targets.filter((target) => !held.includes(target)),
              [...paused, ...held],
              hints,
            ),
    }
  })

/**
 * Look `word` up in the plan's targets, stopping at the first hit.
 * `context` only goes to servers that list the `context` feature and are set to take it from this place, which
 * `isPrivate` says is a private one.
 * With only paused routes for it, the word is a miss, which the plan's `paused` explains.
 */
export const lookupWord = (
  word: string,
  { languages, paused, targets }: LookupPlan,
  context: LookupContext | undefined,
  isPrivate: boolean,
  hasReview: HasReview,
): ResultAsync<LookupOutcome, DictError> =>
  languages.length === 0 && paused.length === 0
    ? errAsync(noServerError())
    : tryTargets(word, context, isPrivate, hasReview, targets)
