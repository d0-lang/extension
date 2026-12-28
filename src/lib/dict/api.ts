import { ResultAsync, err, errAsync, fromThrowable, ok, safeTry, type Result } from "neverthrow"
import { verifyEd25519 } from "./crypto"
import { isValidSplit } from "./entries"
import {
  badRequestError,
  bodyError,
  fromUnknown,
  httpError,
  legalChangedError,
  missingSignatureError,
  nonceError,
  signatureError,
  unsupportedLangError,
  type DictError,
} from "./errors"
import {
  labelsResultSchema,
  legalChangedSchema,
  lookupErrorSchema,
  lookupResultSchema,
  newSourceSchema,
  parseBody,
  publicKeySchema,
  serverMetaSchema,
  type LabelsResult,
  type LookupResult,
  type ServerMeta,
} from "./schemas"
import { isDowngrade, normalizeServerUrl } from "./url"

/** Covers reading the body too, because the signal stays attached to the response. */
const REQUEST_TIMEOUT_MS = 10_000

// Redirects are refused, because they would carry a word to an address the user never added. A server moves with new_source.
const request = ResultAsync.fromThrowable(
  (url: string, init?: RequestInit, timeoutMs: number = REQUEST_TIMEOUT_MS) =>
    fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(timeoutMs) }),
  fromUnknown,
)

const readJson = (response: Response): ResultAsync<unknown, DictError> =>
  ResultAsync.fromPromise(response.json(), fromUnknown)

const parseJson = (text: string, label: string): Result<unknown, DictError> =>
  fromThrowable(
    (): unknown => JSON.parse(text) as unknown,
    () => bodyError(label),
  )()

/** Unsigned `/v1/get-key`. The client pins this key and verifies later meta with it. */
export const getKey = (baseUrl: string): ResultAsync<string, DictError> =>
  request(`${baseUrl}/v1/get-key`).andThen((response) => {
    if (!response.ok) {
      return errAsync(httpError("get-key", response.status))
    }
    return readJson(response).andThen((body) =>
      parseBody(publicKeySchema, body, "get-key").map(({ key }) => key),
    )
  })

export type GetMetaOk = { url: string; meta: ServerMeta }

/** Number of possible new_source redirects */
const MAX_SOURCE_HOPS = 5

/**
 * Get `/v1/get-meta` signed with `publicKey`.
 *
 * The body is verified as raw bytes (`X-Signature` + `X-Nonce` echo). A valid
 * new_source redirect is followed with the same public key, but never from https
 * to http. `seen` is the followed trail, used for recursion only.
 *
 * @returns the metadata and the URL it came from (the last hop, not `baseUrl`)
 */
export const getMeta = (
  url: string,
  publicKey: string,
  seen: ReadonlyArray<string> = [],
): ResultAsync<GetMetaOk, DictError> =>
  safeTry(async function* () {
    if (seen.includes(url) || seen.length >= MAX_SOURCE_HOPS) {
      return err(bodyError("get-meta"))
    }

    const nonce = crypto.randomUUID()
    const response = yield* request(`${url}/v1/get-meta`, {
      headers: { "X-Nonce": nonce },
    })
    if (!response.ok) {
      return err(httpError("get-meta", response.status))
    }

    const bytes = new Uint8Array(yield* ResultAsync.fromPromise(response.arrayBuffer(), fromUnknown))
    const signature = response.headers.get("x-signature")
    if (signature === null || signature.length === 0) {
      return err(missingSignatureError())
    }
    // Verify the exact body bytes against the safed public key, then parse.
    const isValid = yield* ResultAsync.fromPromise(verifyEd25519(publicKey, bytes, signature), fromUnknown)
    if (!isValid) {
      return err(signatureError())
    }

    const json = yield* parseJson(new TextDecoder().decode(bytes), "get-meta")
    const moved = newSourceSchema.safeParse(json)
    if (moved.success) {
      if (moved.data.nonce !== nonce) {
        return err(nonceError())
      }
      const next = yield* normalizeServerUrl(moved.data.new_source).mapErr(() => bodyError("get-meta"))
      if (isDowngrade(url, next)) {
        return err(bodyError("get-meta"))
      }
      return ok(yield* getMeta(next, publicKey, [...seen, url]))
    }

    const meta = yield* parseBody(serverMetaSchema, json, "get-meta")
    if (meta.nonce !== nonce) {
      return err(nonceError())
    }
    return ok({ url, meta })
  })

/** The sentence around a word, and which copy of the word in it was looked up (the protocol's `at`). */
export type LookupContext = { text: string; at: number | undefined }

/**
 * Post `/v1/lookup`. A word the server does not know is `ok` with no entries.
 * `context` is the sentence around `word`; pass it only to servers that list the `context` feature.
 * `legal` is the `X-Legal` header, from `legalHeader`.
 * Segments that do not split `word`, or the whole word the first entry's `match` names, are dropped.
 */
export const lookup = (
  baseUrl: string,
  word: string,
  lang: string,
  context: LookupContext | undefined,
  legal: string | undefined,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): ResultAsync<LookupResult, DictError> =>
  safeTry(async function* () {
    // In the body and never in the URL: servers and proxies write URLs to their logs.
    const response = yield* request(
      `${baseUrl}/v1/lookup`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(legal === undefined ? {} : { "X-Legal": legal }) },
        body: JSON.stringify({
          word,
          lang,
          ...(context === undefined ? {} : { context: context.text }),
          ...(context?.at === undefined ? {} : { at: context.at }),
        }),
      },
      timeoutMs,
    )
    const text = yield* ResultAsync.fromPromise(response.text(), fromUnknown)

    if (!response.ok) {
      const body = parseJson(text, "lookup").unwrapOr(undefined)
      if (response.status === 412 && legalChangedSchema.safeParse(body).success) {
        return err(legalChangedError(baseUrl))
      }
      const rejection = lookupErrorSchema.safeParse(body)
      if (response.status !== 400 || !rejection.success) {
        return err(httpError("lookup", response.status))
      }
      return err(rejection.data.error === "bad_request" ? badRequestError() : unsupportedLangError())
    }

    const { entries, segments, marked } = yield* parseBody(
      lookupResultSchema,
      yield* parseJson(text, "lookup"),
      "lookup",
    )
    return ok({
      entries,
      ...(segments !== undefined && isValidSplit(segments, word, entries) ? { segments } : {}),
      ...(marked === undefined ? {} : { marked }),
    })
  })

/**
 * Unsigned `/v1/get-labels` for `langs`, the pairs the user has in use on the server.
 * Pairs that were not asked for are dropped, and so is each explanation over the protocol's caps.
 */
export const getLabels = (
  baseUrl: string,
  langs: ReadonlyArray<string>,
): ResultAsync<LabelsResult, DictError> =>
  // Pair codes are lowercase letters and `_`, so the commas go unencoded, as the protocol writes them.
  request(`${baseUrl}/v1/get-labels?lang=${langs.join(",")}`).andThen((response) => {
    if (!response.ok) {
      return errAsync(httpError("get-labels", response.status))
    }
    return readJson(response).andThen((body) =>
      parseBody(labelsResultSchema, body, "get-labels").map((labels) =>
        Object.fromEntries(Object.entries(labels).filter(([pair]) => langs.includes(pair))),
      ),
    )
  })
