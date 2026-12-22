/** What a lookup refused over changed policies brings up, and accepting them from the popover. */
import type { LegalDocument } from "$lib/dict"
import type { AcceptLegalMessage, LegalReview } from "$lib/messages"
import { acceptServerLegal, getServerIssues, getStoredServer } from "$lib/storage"
import { checkOneServer } from "./check"

/** The protocol's limit on metadata fetches a refused lookup starts, for each server. */
const RECHECK_MS = 5 * 60_000

const recheckKey = (url: string) => `legalRecheck:${url}`

/** Whether a refusal from `url` may fetch its metadata now. Kept in session storage, as the worker does not stay up. */
const mayRecheck = async (url: string): Promise<boolean> => {
  const key = recheckKey(url)
  const { [key]: last } = await browser.storage.session.get(key)
  if (typeof last === "number" && Date.now() - last < RECHECK_MS) {
    return false
  }
  await browser.storage.session.set({ [key]: Date.now() })
  return true
}

const readReview = async (url: string): Promise<LegalReview | undefined> => {
  const check = (await mayRecheck(url)) ? await checkOneServer(url).unwrapOr(undefined) : undefined
  // The check may have followed a move, so the server is read at the address it stored.
  const at = check?.url ?? url
  const [server, issues] = await Promise.all([getStoredServer(at), getServerIssues()])
  const issue = issues[at]
  if (server === undefined || issue?.kind !== "legal") {
    return undefined
  }
  const { pending } = issue
  const accepted = server.legal
  const documents: Array<LegalDocument> =
    pending === undefined || accepted === undefined || accepted === null
      ? []
      : [
          ...(accepted.privacyHash === pending.privacyHash ? [] : (["privacy"] as const)),
          ...(accepted.tosHash === pending.tosHash ? [] : (["tos"] as const)),
        ]
  return {
    url: server.url,
    serverName: server.name,
    documents,
    pending: documents.length === 0 ? undefined : pending,
  }
}

/** Reviews being read, by server, so lookups refused together share one metadata fetch and all show what it finds. */
const reading = new Map<string, Promise<LegalReview | undefined>>()

/**
 * After `url` refused a lookup over its policies: fetch its signed metadata, unless that ran too recently, which pauses
 * it when the policies did change, and say what changed. Unset when no verified change waits for the user, or storage
 * fails. Never rejects.
 */
export const legalReview = (url: string): Promise<LegalReview | undefined> => {
  const started = reading.get(url)
  if (started !== undefined) {
    return started
  }
  const review = readReview(url)
    .catch((error: unknown) => {
      console.warn("Could not check a server's policies", url, error)
      return undefined
    })
    .finally(() => reading.delete(url))
  reading.set(url, review)
  return review
}

/** Accept the policies the popover showed, if they are still the ones waiting. */
export const acceptFromPopover = async ({
  url,
  privacyHash,
  tosHash,
}: AcceptLegalMessage): Promise<boolean> => {
  const issue = (await getServerIssues())[url]
  if (issue?.kind !== "legal" || issue.pending === undefined) {
    return false
  }
  if (issue.pending.privacyHash !== privacyHash || issue.pending.tosHash !== tosHash) {
    return false
  }
  return acceptServerLegal(url, issue.pending).unwrapOr(false)
}
