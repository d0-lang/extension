/** Subtitles the extension shows over a video, with the one before above, each word clickable. */
import {
  DEFAULT_SUBTITLE_SETTINGS,
  getSubtitleSettings,
  SUBTITLE_KEYS,
  type SubtitleSettings,
} from "$lib/storage"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { listenWhileValid } from "../listen"
import type { WordHit } from "../page/pick"
import type { Paint } from "../popover/highlight"
import { addCopyMenu } from "./copy"
import { shownAt, translationAt, type Cue } from "./cues"
import { oneLine } from "./lines"
import type { Host } from "./host"
import { createOverlay, removeLeftovers, type Overlay } from "./overlay"
import { keepPressFromPage } from "./press"
import type { Shown } from "./rows"
import { createSteering } from "./steer"

export type SubtitlesOptions = {
  /** Word lookup as a whole. Without it the subtitles are the site's own. */
  isEnabled: () => boolean
  /** `lang` is the track's language, and `byPad` whether a gamepad asked for it. */
  lookUp: (hit: WordHit, lang: string, byPad: boolean) => void
  /** Whether the open popover is the lookup of `hit`. */
  isShown: (hit: WordHit) => boolean
  /** Whether a popover is open, on a subtitle word or not. */
  isOpen: () => boolean
  /** Closes the popover. */
  close: () => void
}

/** A track's cues and their language. `fast` is whether they mostly change within a couple of seconds. */
export type Track = { lang: string; cues: ReadonlyArray<Cue>; fast: boolean }

/**
 * What a site shows now: the video, the player it plays in, and the track it has on. `hidden` is whether no cue is to
 * show for now, like during an ad. `key` names the video, since a drag places the subtitles for one video.
 * `translation` is a track in another language, shown as a hint at the other edge of the player. `shiftMs` shows both
 * tracks' cues that much later than they have them, or earlier when negative.
 */
export type Frame = {
  player: HTMLElement
  video: HTMLVideoElement
  track: Track
  translation?: Track | undefined
  hidden: boolean
  key: string | undefined
  shiftMs?: number
}

/** Where a site's subtitles come from. */
export type Source = {
  host: Host
  /** Whether the site's switch is on. Read again when one of `keys` changes in storage. */
  isOn: () => Promise<boolean>
  keys: ReadonlyArray<string>
  /** What shows now, or `undefined` when the extension's subtitles are not to show, leaving the site's own. */
  frame: (settings: SubtitleSettings) => Frame | undefined
  /** Whether keys and a gamepad steer the subtitles in `player`. Without it the keys stay the site's. */
  isSteered?: (player: HTMLElement) => boolean
}

/** `shown` and its line before, each on one line when `long`, for the overlay to wrap. */
const lined = (shown: Shown | undefined, long: boolean): Shown | undefined =>
  shown === undefined || !long
    ? shown
    : {
        ...shown,
        ...oneLine(shown),
        previous: shown.previous === undefined ? undefined : oneLine(shown.previous),
      }

/**
 * Shows the subtitles `source` finds, in place of the site's own, once `start` is called. A lookup pauses the video
 * until its popover closes.
 */
export const showSubtitles = (
  ctx: ContentScriptContext,
  { isEnabled, lookUp, isShown, isOpen, close }: SubtitlesOptions,
  source: Source,
) => {
  let on = true
  let settings: SubtitleSettings = DEFAULT_SUBTITLE_SETTINGS
  let copyMenu: ReturnType<typeof addCopyMenu> | undefined
  /** Whether the overlay slides, which depends on the track as well as the settings. */
  let overlaySlides: boolean | undefined
  let overlay: Overlay | undefined
  let frame: Frame | undefined
  let key: string | undefined
  let pausedVideo: HTMLVideoElement | undefined
  /** Ends the wait for `pausedVideo` to play by other means, like the space key. */
  let stopWatchingPlay: AbortController | undefined
  /** Whether a lookup of a subtitle word is open, which an overlay made again while it is keeps holding. */
  let lookingUp = false
  let running = false

  const removeOverlay = () => {
    copyMenu?.remove()
    copyMenu = undefined
    overlay?.remove()
    overlay = undefined
  }
  // An overlay left behind by a reloaded extension would keep the site's own subtitles hidden.
  removeLeftovers()
  ctx.onInvalidated(removeOverlay)

  const loadSettings = async () => {
    const [isOn, subtitles] = await Promise.all([source.isOn(), getSubtitleSettings()])
    on = isOn
    if (JSON.stringify(subtitles) !== JSON.stringify(settings)) {
      settings = subtitles
      // Drawn again with the new settings on the next frame.
      removeOverlay()
    }
  }
  void loadSettings()
  listenWhileValid(ctx, browser.storage.onChanged, (changes) => {
    if ([...source.keys, ...SUBTITLE_KEYS].some((name) => name in changes)) {
      void loadSettings()
    }
  })

  /** Closes the lookup once `video` plays again, since the lookup is what paused it. */
  const watchPlay = (video: HTMLVideoElement) => {
    stopWatchingPlay?.abort()
    stopWatchingPlay = new AbortController()
    video.addEventListener(
      "play",
      () => {
        // A `play` queued just before the pause arrives after it, with the video paused again.
        if (!video.paused) {
          steering?.drop()
          close()
        }
      },
      { signal: AbortSignal.any([stopWatchingPlay.signal, ctx.signal]) },
    )
  }

  /** Pauses `video` until the popover closes, or a word picked by key is let go. */
  const pause = (video: HTMLVideoElement) => {
    if (!video.paused) {
      video.pause()
      pausedVideo = video
      watchPlay(video)
    }
  }

  const leavePaused = () => {
    stopWatchingPlay?.abort()
    stopWatchingPlay = undefined
    pausedVideo = undefined
  }

  const onWord = (hit: WordHit, byPad = false) => {
    if (frame === undefined || overlay === undefined) {
      return
    }
    // Clicking the word again, or another word its match covers, closes its lookup, which plays the video again.
    if (isShown(hit) || overlay.isMarked(hit)) {
      close()
      return
    }
    lookUp(hit, frame.track.lang, byPad)
    // After the lookup, since opening it can close the one before, which plays the video again and lets the
    // subtitles move.
    lookingUp = true
    overlay.hold(true)
    pause(frame.video)
  }

  const onClick = (hit: WordHit) => {
    steering?.drop()
    onWord(hit)
  }

  const update = () => {
    frame = on && isEnabled() ? source.frame(settings) : undefined
    if (frame?.key !== undefined && frame.key !== key) {
      key = frame.key
      overlay?.resetPosition()
    }
    // The overlay hides the site's own subtitles while it is there, so it goes when the extension's are not to show.
    if (frame === undefined) {
      removeOverlay()
      return
    }
    const { player, video, track, translation, hidden, shiftMs = 0 } = frame
    // A fast track shows without the slide, so its subtitles do not keep moving.
    const slide = settings.slide && !(settings.calm && track.fast)
    if (overlay?.player !== player || overlaySlides !== slide) {
      removeOverlay()
      overlay = createOverlay(ctx, player, source.host, onClick, { ...settings, slide })
      overlay.hold(lookingUp)
      copyMenu = addCopyMenu(ctx, overlay, close)
      overlaySlides = slide
    }
    const ms = video.currentTime * 1000 - shiftMs
    const hint =
      hidden || translation === undefined
        ? undefined
        : lined(translationAt(translation.cues, ms, settings.styles), settings.longLines)
    overlay.show(
      hidden ? undefined : lined(shownAt(track.cues, ms, settings.styles), settings.longLines),
      track.lang,
      hint === undefined || translation === undefined ? undefined : { cue: hint, lang: translation.lang },
    )
  }

  const steering =
    source.isSteered === undefined
      ? undefined
      : createSteering(ctx, {
          shown: () =>
            frame === undefined ||
            overlay === undefined ||
            frame.hidden ||
            source.isSteered?.(frame.player) !== true
              ? undefined
              : { frame, overlay },
          lookUp: onWord,
          isOpen: () => lookingUp || isOpen(),
          close,
          pause,
          leavePaused,
        })

  /** Whether the last update failed, so a failure that goes on is reported once. */
  let failing = false
  const tick = (now: number) => {
    try {
      update()
      steering?.follow(now)
      failing = false
    } catch (error) {
      // Without the overlay, the site's own subtitles show, and the next frame tries again.
      removeOverlay()
      if (!failing) {
        console.warn("Could not show the subtitles", error)
      }
      failing = true
    }
    ctx.requestAnimationFrame(tick)
  }

  return {
    /** Starts following the video. Only pages with subtitles to show pay for it. */
    start: () => {
      if (!running) {
        running = true
        tick(performance.now())
      }
    },
    /** Plays the video again if a lookup paused it, unless the word is still picked. */
    popoverClosed: () => {
      lookingUp = false
      if (steering?.isPicking() === true) {
        return
      }
      overlay?.hold(false)
      const video = pausedVideo
      leavePaused()
      void video?.play().catch(() => {})
    },
    /**
     * Keeps a press on the player that closes the popover from the player, while a lookup keeps the video paused.
     * Closing plays the video, and the player would take the press as a pause.
     */
    keepClosingPress: (event: PointerEvent) => {
      // A press is a pointer's, which plays on rather than going back to the word.
      steering?.drop()
      if (
        pausedVideo !== undefined &&
        overlay !== undefined &&
        event.composedPath().includes(overlay.player)
      ) {
        keepPressFromPage(ctx, event)
      }
    },
    /** Whether `event` happened on the subtitles. */
    contains: (event: Event): boolean => overlay?.contains(event) ?? false,
    /** Whether `node` is in the subtitles. */
    holds: (node: Node): boolean => overlay?.holds(node) ?? false,
    /** How to mark words around `node`, when it is in the subtitles. */
    markFor: (node: Node): Paint | undefined => (overlay?.holds(node) === true ? overlay.mark : undefined),
  }
}

export type Subtitles = ReturnType<typeof showSubtitles>
