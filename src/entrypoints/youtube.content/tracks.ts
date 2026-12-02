/** Tells the content script which tracks the creator made for the video playing, and its channel. */
import {
  CAPTION_TRACKS_EVENT,
  TIMEDTEXT_READY_EVENT,
  type CaptionTracks,
  type CreatorTrack,
} from "$lib/captions"

/** A caption track as the player's response lists it. */
type ListedTrack = {
  languageCode?: unknown
  kind?: unknown
  baseUrl?: unknown
  name?: { simpleText?: unknown }
}

type PlayerResponse = {
  videoDetails?: { videoId?: unknown; channelId?: unknown }
  captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: unknown } }
}

type Player = HTMLElement & { getPlayerResponse?: () => PlayerResponse | undefined }

type Reporter = Pick<Window, "addEventListener" | "dispatchEvent" | "setInterval"> & {
  document: Pick<Document, "querySelector">
}

/** For tracks changing with the video, which no event tells of. */
const CHECK_MS = 1000

/** The creator's tracks in `list`, without YouTube's auto captions and anything not shaped like a track. */
export const creatorTracks = (list: unknown): Array<CreatorTrack> =>
  Array.isArray(list)
    ? list.flatMap((track: unknown) => {
        if (typeof track !== "object" || track === null) {
          return []
        }
        const { languageCode, kind, baseUrl, name } = track as ListedTrack
        if (typeof languageCode !== "string" || languageCode === "" || kind === "asr") {
          return []
        }
        const label = name?.simpleText
        return [
          {
            lang: languageCode,
            // Its URL names it the way a request for it has to.
            name: (typeof baseUrl === "string" && URL.parse(baseUrl)?.searchParams.get("name")) || "",
            label: typeof label === "string" && label !== "" ? label : languageCode,
          },
        ]
      })
    : []

/** The tracks in `response`, which names its video and channel too, so they cannot come from different videos. */
export const captionTracksOf = (response: PlayerResponse | undefined): CaptionTracks | undefined => {
  const videoId = response?.videoDetails?.videoId
  const channelId = response?.videoDetails?.channelId
  if (typeof videoId !== "string" || videoId === "") {
    return undefined
  }
  return {
    videoId,
    channelId: typeof channelId === "string" && channelId !== "" ? channelId : undefined,
    tracks: creatorTracks(response?.captions?.playerCaptionsTracklistRenderer?.captionTracks),
  }
}

/** While `isOn`, dispatches the tracks of the video playing when they change, and again when a content script listens. */
export const reportTracks = (win: Reporter, isOn: () => boolean) => {
  let last: string | undefined
  const dispatch = () => {
    if (last !== undefined) {
      win.dispatchEvent(new CustomEvent(CAPTION_TRACKS_EVENT, { detail: last }))
    }
  }
  win.addEventListener(TIMEDTEXT_READY_EVENT, dispatch)
  win.setInterval(() => {
    const player = win.document.querySelector<Player>("#movie_player")
    // An ad has a response of its own.
    if (!isOn() || player === null || player.classList.contains("ad-showing")) {
      return
    }
    const tracks = captionTracksOf(player.getPlayerResponse?.())
    // A string, because an object made in one world does not reach the other whole in every browser.
    const detail = tracks === undefined ? undefined : JSON.stringify(tracks)
    if (detail !== undefined && detail !== last) {
      last = detail
      dispatch()
    }
  }, CHECK_MS)
}
