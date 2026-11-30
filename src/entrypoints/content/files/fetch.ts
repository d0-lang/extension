/** Reading a file the page's player downloads, again from the extension. */
import { errAsync, ResultAsync } from "neverthrow"
import { toError } from "$lib/errors"

/** The text at `url`, unless `signal` stops it first. */
export const fetchText = (url: string, signal?: AbortSignal): ResultAsync<string, Error> =>
  ResultAsync.fromPromise(fetch(url, { signal }), toError).andThen((response) =>
    response.ok
      ? ResultAsync.fromPromise(response.text(), toError)
      : errAsync(new Error(`HTTP ${response.status}`)),
  )

/** A subtitle file to read: a name that tells it from the others, and its text, which `signal` stops. */
export type SiteFile = { name: string; text: (signal: AbortSignal) => ResultAsync<string, Error> }
