/** Which of the creator's tracks can be the translation, and which of them is. */
import { baseLanguage, type CreatorTrack } from "$lib/captions"

/** The creator's tracks not in `lang`, the subtitles' language, which would show the same words again. */
export const offered = (tracks: ReadonlyArray<CreatorTrack>, lang: string): Array<CreatorTrack> =>
  tracks.filter((track) => baseLanguage(track.lang) !== baseLanguage(lang))

/** The track of `tracks` in `lang`, else one in another variety of it, like `en-GB` for `en`. */
export const trackIn = (
  tracks: ReadonlyArray<CreatorTrack>,
  lang: string | undefined,
): CreatorTrack | undefined =>
  lang === undefined
    ? undefined
    : (tracks.find((track) => track.lang === lang) ??
      tracks.find((track) => baseLanguage(track.lang) === baseLanguage(lang)))
