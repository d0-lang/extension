/** Gets a creator's track the player did not download, with the token of one it did. */
import type { CreatorTrack } from "$lib/captions"
import { errAsync, okAsync, ResultAsync } from "neverthrow"
import { trackOf, type Track } from "../track"

/** Why a track could not be had. */
export type TrackError = "unreachable" | "refused" | "unreadable"

/** The request for `wanted`: the one `from` came from, with its language and name. YouTube's signature covers neither. */
export const requestFor = (from: Track, wanted: CreatorTrack): string => {
  const url = new URL(from.url)
  url.searchParams.set("lang", wanted.lang)
  if (wanted.name === "") {
    url.searchParams.delete("name")
  } else {
    url.searchParams.set("name", wanted.name)
  }
  // They ask for auto captions and YouTube's translations, and a creator's track has neither.
  url.searchParams.delete("kind")
  url.searchParams.delete("tlang")
  return url.href
}

export const fetchTrack = (from: Track, wanted: CreatorTrack): ResultAsync<Track, TrackError> => {
  const url = requestFor(from, wanted)
  return ResultAsync.fromPromise(fetch(url), (): TrackError => "unreachable")
    .andThen((response) =>
      response.ok
        ? ResultAsync.fromPromise(response.text(), (): TrackError => "unreachable")
        : errAsync<string, TrackError>("refused"),
    )
    .andThen((body) => {
      // Without a token the answer is empty, which is no track either.
      const track = trackOf({ url, body })
      return track === undefined ? errAsync<Track, TrackError>("unreadable") : okAsync(track)
    })
}
