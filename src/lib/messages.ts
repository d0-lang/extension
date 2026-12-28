/** Messages between the background script and the content script's popover. */
import { ResultAsync, err, ok } from "neverthrow"
import type { LookupContext } from "./dict/api"
import { fromUnknown, type DictError } from "./dict/errors"
import type { LegalDocument } from "./dict/legal"
import type { BoundRoute, LookupOutcome } from "./dict/lookup"
import type { LookupHints } from "./dict/rank"
import { isLastLookup, type LastLookup } from "./storage/lookups"
import { parseRoute, type Route } from "./storage/routes"
import type { PendingLegal } from "./storage/servers"

/** Background to content: the context menu item was pressed in this frame. */
export type OpenLookupMessage = { type: "lookup:open"; selectionText: string | undefined }

/** Content to background: fetch this word. `context` is the sentence around it, and the background decides which servers get it. */
export type LookupRequestMessage = {
  type: "lookup:request"
  word: string
  hints: LookupHints
  context: LookupContext | undefined
}

/**
 * A server refused a lookup because its policies changed, and its signed metadata says so too.
 * `documents` are the ones that changed. Empty, with `pending` unset, when the server added or dropped its policies,
 * which only settings can review.
 */
export type LegalReview = {
  url: string
  serverName: string
  documents: Array<LegalDocument>
  pending: PendingLegal | undefined
}

/**
 * Plain data, because a `Result` does not survive messaging. `languages` are the bound routes a lookup can ask.
 * `paused` are bound but skipped until the user resolves their server's issue.
 * `tried` are the keys of the routes asked, in order, whether or not one answered.
 * `held` are the keys of the `languages` a word from this private place goes to only when the user picks one for it.
 */
export type LookupReply = {
  languages: Array<BoundRoute>
  paused: Array<BoundRoute>
  tried: Array<string>
  held?: Array<string>
} & (({ ok: true } & LookupOutcome) | { ok: false; error: DictError; review?: LegalReview })

/**
 * Content to background: the popover shows `lookup`, answered or missed, which the report page then offers. Unset when
 * it shows a word no server was asked for, or a failure, so there is nothing to offer.
 */
export type ShownLookupMessage = { type: "lookup:shown"; lookup?: LastLookup }

/** Content to background: fetch the recording at `url`, so the request carries nothing of the page. */
export type AudioRequestMessage = { type: "audio:request"; url: string }

/** The recording's bytes in base64, because Chrome sends messages as JSON. */
export type AudioReply = { ok: true; data: string } | { ok: false; error: DictError }

export const isOpenLookupMessage = (message: unknown): message is OpenLookupMessage =>
  (message as OpenLookupMessage | undefined)?.type === "lookup:open"

export const isLookupRequestMessage = (message: unknown): message is LookupRequestMessage =>
  (message as LookupRequestMessage | undefined)?.type === "lookup:request" &&
  typeof (message as LookupRequestMessage).word === "string" &&
  isLookupContext((message as LookupRequestMessage).context)

export const isShownLookupMessage = (message: unknown): message is ShownLookupMessage =>
  (message as ShownLookupMessage | undefined)?.type === "lookup:shown" &&
  ((message as ShownLookupMessage).lookup === undefined ||
    isLastLookup((message as ShownLookupMessage).lookup))

const isLookupContext = (value: unknown): value is LookupContext | undefined =>
  value === undefined ||
  (typeof (value as LookupContext).text === "string" &&
    ["number", "undefined"].includes(typeof (value as LookupContext).at))

const sendLookupRequest = ResultAsync.fromThrowable(
  (word: string, hints: LookupHints, context: LookupContext | undefined): Promise<LookupReply | undefined> =>
    browser.runtime.sendMessage({
      type: "lookup:request",
      word,
      hints,
      context,
    } satisfies LookupRequestMessage),
  fromUnknown,
)

/** Ask the background script for `word`. Always resolves. */
export const requestLookup = (
  word: string,
  hints: LookupHints,
  context: LookupContext | undefined,
): Promise<LookupReply> =>
  sendLookupRequest(word, hints, context).match(
    (reply): LookupReply =>
      reply ?? {
        ok: false,
        languages: [],
        paused: [],
        tried: [],
        error: fromUnknown("The background script did not reply"),
      },
    (error): LookupReply => ({ ok: false, languages: [], paused: [], tried: [], error }),
  )

/** The route that answered `reply`. Unset on a miss or a failure. */
export const answeredRoute = (reply: LookupReply): Route | undefined =>
  reply.ok && reply.lang !== undefined && reply.server !== undefined
    ? { lang: reply.lang, url: reply.server }
    : undefined

/**
 * The route a report on `reply` goes to: the one that answered, or on a miss the one ranked first.
 * Unset when the lookup failed, or no route was asked.
 */
export const reportRoute = (reply: LookupReply): Route | undefined =>
  reply.ok ? (answeredRoute(reply) ?? parseRoute(reply.tried[0] ?? "")) : undefined

/** Tell the background which answer the popover shows, or that it shows none to report. */
export const sendShownLookup = (word: string, reply: LookupReply): void => {
  const route = reportRoute(reply)
  browser.runtime
    .sendMessage({
      type: "lookup:shown",
      ...(route === undefined ? {} : { lookup: { word, lang: route.lang, server: route.url } }),
    } satisfies ShownLookupMessage)
    .catch((error: unknown) => console.warn("Could not keep the shown lookup", error))
}

/** Content to background: the user accepted the policies `review` showed. */
export type AcceptLegalMessage = { type: "legal:accept"; url: string; privacyHash: string; tosHash: string }

export const isAcceptLegalMessage = (message: unknown): message is AcceptLegalMessage =>
  (message as AcceptLegalMessage | undefined)?.type === "legal:accept" &&
  typeof (message as AcceptLegalMessage).url === "string" &&
  typeof (message as AcceptLegalMessage).privacyHash === "string" &&
  typeof (message as AcceptLegalMessage).tosHash === "string"

/** Accept the policies `review` showed. Resolves to whether they were still the ones waiting. */
export const acceptLegal = async ({ url, pending }: LegalReview): Promise<boolean> => {
  if (pending === undefined) {
    return false
  }
  const accepted: unknown = await browser.runtime
    .sendMessage({
      type: "legal:accept",
      url,
      privacyHash: pending.privacyHash,
      tosHash: pending.tosHash,
    } satisfies AcceptLegalMessage)
    .catch((error: unknown) => console.warn("Could not accept the policies", error))
  return accepted === true
}

/** Content to background: open settings on the servers, with the review of the server at `review` open if set. */
export type OpenServersMessage = { type: "servers:open"; review?: string }

export const isOpenServersMessage = (message: unknown): message is OpenServersMessage =>
  (message as OpenServersMessage | undefined)?.type === "servers:open" &&
  ["string", "undefined"].includes(typeof (message as OpenServersMessage).review)

export const openServers = (review?: string): void => {
  browser.runtime
    .sendMessage({
      type: "servers:open",
      ...(review === undefined ? {} : { review }),
    } satisfies OpenServersMessage)
    .catch((error: unknown) => console.warn("Could not open settings", error))
}

/** Content to background: open the report page for the lookup this tab's popover shows. */
export type OpenReportMessage = { type: "report:open" }

export const isOpenReportMessage = (message: unknown): message is OpenReportMessage =>
  (message as OpenReportMessage | undefined)?.type === "report:open"

/** Ask the background to open the report page next to this tab. */
export const openReport = (): void => {
  browser.runtime
    .sendMessage({ type: "report:open" } satisfies OpenReportMessage)
    .catch((error: unknown) => console.warn("Could not open the report page", error))
}

export const isAudioRequestMessage = (message: unknown): message is AudioRequestMessage =>
  (message as AudioRequestMessage | undefined)?.type === "audio:request" &&
  typeof (message as AudioRequestMessage).url === "string"

const sendAudioRequest = ResultAsync.fromThrowable(
  (url: string): Promise<AudioReply | undefined> =>
    browser.runtime.sendMessage({ type: "audio:request", url } satisfies AudioRequestMessage),
  fromUnknown,
)

/** Ask the background script for the recording at `url`. */
export const requestAudio = (url: string): ResultAsync<ArrayBuffer, DictError> =>
  sendAudioRequest(url).andThen((reply) =>
    reply === undefined
      ? err(fromUnknown("The background script did not reply"))
      : reply.ok
        ? ok(Uint8Array.from(atob(reply.data), (char) => char.charCodeAt(0)).buffer)
        : err(reply.error),
  )

/** Content to background: which of `lemmas` Anki already has a card for. */
export type InAnkiMessage = { type: "anki:in-anki"; lemmas: Array<string> }

export const isInAnkiMessage = (message: unknown): message is InAnkiMessage =>
  (message as InAnkiMessage | undefined)?.type === "anki:in-anki" &&
  Array.isArray((message as InAnkiMessage).lemmas) &&
  (message as InAnkiMessage).lemmas.every((lemma) => typeof lemma === "string")

/** Ask the background which of `lemmas` are in Anki. None when Anki cannot be asked, as a warning there is only a hint. */
export const askInAnki = (lemmas: Array<string>): Promise<Array<string>> =>
  browser.runtime
    .sendMessage({ type: "anki:in-anki", lemmas } satisfies InAnkiMessage)
    .then((found: unknown) =>
      Array.isArray(found) ? found.filter((lemma): lemma is string => typeof lemma === "string") : [],
    )
    .catch(() => [])
