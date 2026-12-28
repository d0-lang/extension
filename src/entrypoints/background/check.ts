/** Server check: the protocol fetches metadata again whenever the client starts, and at least once a day while it runs. */
import { ResultAsync, ok, safeTry } from "neverthrow"
import {
  acceptedLegal,
  creditSources,
  handshake,
  legalChanged,
  pendingLegal,
  refreshLabels,
  type ServerLegal,
} from "$lib/dict"
import { leavesDevice } from "$lib/dict/url"
import { toError } from "$lib/errors"
import {
  getServers,
  getStoredServer,
  saveCheckedServer,
  type BoundServer,
  type ServerIssue,
} from "$lib/storage"
import { checkInTurn } from "$lib/storage/lock"

const DAILY_ALARM = "check-servers"
const DAY_MINUTES = 24 * 60

/**
 * Has the browser wake the background once a day, since it does not stay alive for a timer.
 * An alarm already set is left alone, because setting it again would start its day over.
 */
export const scheduleDailyCheck = async (): Promise<void> => {
  if ((await browser.alarms.get(DAILY_ALARM)) === undefined) {
    await browser.alarms.create(DAILY_ALARM, { periodInMinutes: DAY_MINUTES })
  }
}

export const isDailyCheck = (alarm: { name: string }): boolean => alarm.name === DAILY_ALARM

/**
 * `name` and `url` are the ones now stored. `failed` changes nothing, since a server can be down for a moment.
 * `gone` changes nothing either: the user removed or replaced the server while it was checked.
 */
export type CheckResult = { name: string; url: string } & (
  | { kind: "ok" | "failed" | "gone" }
  | { kind: "moved"; movedFrom: string }
  | { kind: "legal"; movedFrom?: string }
  | { kind: "identity" | "broken" }
)

const checkServer = (server: BoundServer): ResultAsync<CheckResult, Error> =>
  ResultAsync.fromPromise(
    checkInTurn(server.url, async () => checkNow(server)),
    toError,
  ).andThen((result) => result)

const checkNow = (server: BoundServer): ResultAsync<CheckResult, Error> =>
  safeTry(async function* () {
    const gone: CheckResult = { kind: "gone", name: server.name, url: server.url }
    const result = await handshake(server.url)
    if (result.isErr()) {
      const { kind } = result.error
      if (kind !== "identity" && kind !== "broken") {
        return ok<CheckResult>({ kind: "failed", name: server.name, url: server.url })
      }
      const saved = yield* saveCheckedServer(server, (current) => ({ server: current, issue: { kind } }))
      return ok<CheckResult>(saved ? { kind, name: server.name, url: server.url } : gone)
    }
    const { url, meta, movedFrom } = result.value
    let changed = false
    let left = false
    // Languages the server stopped listing stay mapped, so they come back if it lists them again.
    // Changed policies stay unaccepted until the user reviews them.
    const saved = yield* saveCheckedServer(server, (current) => {
      // The user agreed to nothing for a server on this computer, so anywhere else they are asked first.
      left = leavesDevice(current.url, url)
      const accepted = left ? undefined : current.legal
      changed = legalChanged(accepted, meta.legal)
      return {
        server: {
          url,
          key: current.key,
          name: meta.name,
          languages: meta.languages,
          verificationUrls: meta.verification_urls,
          features: meta.features,
          legal: changed ? accepted : acceptedLegal(meta.legal),
          // Not a policy change, so a new list is saved without asking.
          sources: creditSources(meta.sources),
          // Not a policy change either, so lookups go on.
          ...(meta.report_url === undefined ? {} : { reportUrl: meta.report_url }),
        },
        issue: changed ? legalIssue(meta.legal) : undefined,
      }
    })
    if (!saved) {
      return ok(gone)
    }
    if (changed) {
      return ok<CheckResult>({
        kind: "legal",
        name: meta.name,
        url,
        ...(left && movedFrom !== undefined ? { movedFrom } : {}),
      })
    }
    // Explanations are a display extra, so a failed fetch keeps the last copy and the check goes on.
    const labels = await refreshLabels(url)
    if (labels.isErr()) {
      console.warn("Could not fetch label explanations", url, labels.error)
    }
    return ok<CheckResult>(
      movedFrom === undefined
        ? { kind: "ok", name: meta.name, url }
        : { kind: "moved", name: meta.name, url, movedFrom },
    )
  })

const legalIssue = (legal: ServerLegal | undefined): ServerIssue => {
  const pending = pendingLegal(legal)
  return pending === undefined ? { kind: "legal" } : { kind: "legal", pending }
}

/**
 * Handshake with every bound server, one at a time.
 * New metadata and a verified move are saved. A changed key, a failed signature or changed policies are stored as an issue.
 * `pending` and `results` are used for recursion only.
 */
export const checkServers = (
  pending: Array<BoundServer> | undefined = undefined,
  results: Array<CheckResult> = [],
): ResultAsync<Array<CheckResult>, Error> =>
  safeTry(async function* () {
    const [server, ...rest] = pending ?? Object.values(yield* ResultAsync.fromPromise(getServers(), toError))
    if (server === undefined) {
      return ok(results)
    }
    const result = yield* checkServer(server)
    return ok(yield* checkServers(rest, [...results, result]))
  })

/** Handshake with the server at `url` alone, as `checkServers` does. Unset when it is not bound. */
export const checkOneServer = (url: string): ResultAsync<CheckResult | undefined, Error> =>
  safeTry(async function* () {
    const server = yield* ResultAsync.fromPromise(getStoredServer(url), toError)
    return ok(server === undefined ? undefined : yield* checkServer(server))
  })
