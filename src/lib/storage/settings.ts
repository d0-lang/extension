/** Lookup toggle, YouTube subtitles and how subtitles show, theme, text size and how the looked-up word is marked. */

/** `system` follows the OS colour scheme. */
export type Theme = "system" | "light" | "dark"

const themes: ReadonlyArray<string> = ["system", "light", "dark"] satisfies Array<Theme>

/** How the looked-up word is marked on the page: a tinted background or an underline. */
export type MarkStyle = "tint" | "underline"

const markStyles: ReadonlyArray<string> = ["tint", "underline"] satisfies Array<MarkStyle>

/** How much larger than usual the popover is drawn, with its text. */
export const TEXT_SCALES: ReadonlyArray<number> = [1, 1.15, 1.3, 1.5]

/** The same for a popover opened with a gamepad, which is likely read from further away. */
export const PAD_TEXT_SCALES: ReadonlyArray<number> = [1, 1.25, 1.5, 1.75, 2]

/** How large subtitles are, times the size they have for the player's. */
export const SUBTITLE_SCALES: ReadonlyArray<number> = [0.75, 1, 1.25]

/** Where subtitles start in the player, before a drag moves them. */
export type SubtitlePosition = "bottom" | "top"

const subtitlePositions: ReadonlyArray<string> = ["bottom", "top"] satisfies Array<SubtitlePosition>

/** How subtitles show on every site the extension draws them on. */
export type SubtitleSettings = {
  /** Whether the row the cue before ended on shows above the cue. */
  previous: boolean
  /** Whether that row slides up when the next cue starts. */
  slide: boolean
  /** Whether a track whose cues mostly change within a couple of seconds shows without the slide. */
  calm: boolean
  position: SubtitlePosition
  /** One of `SUBTITLE_SCALES`. */
  scale: number
  /** Whether the colours, italics and places subtitles come with show. */
  styles: boolean
  /** Whether subtitles fill the player's width rather than keep their line breaks. YouTube's auto captions are also cut wider. */
  longLines: boolean
}

const empty = {
  lookupEnabled: true,
  youtubeCaptions: true,
  videoSubtitles: true,
  subtitles: {
    previous: true,
    slide: true,
    calm: true,
    position: "bottom",
    scale: 1,
    styles: true,
    longLines: false,
  } as SubtitleSettings,
  theme: "system" as Theme,
  markStyle: "tint" as MarkStyle,
  wordMarks: true,
  textScale: 1,
  padTextScale: 1.5,
}

export const getLookupEnabled = async (): Promise<boolean> => {
  const { lookupEnabled } = await browser.storage.local.get("lookupEnabled")
  return typeof lookupEnabled === "boolean" ? lookupEnabled : empty.lookupEnabled
}

export const setLookupEnabled = async (lookupEnabled: boolean): Promise<void> => {
  await browser.storage.local.set({ lookupEnabled })
}

/** Whether YouTube's subtitles are shown by the extension, with the one before above and each word clickable. */
export const getYoutubeCaptions = async (): Promise<boolean> => {
  const { youtubeCaptions } = await browser.storage.local.get("youtubeCaptions")
  return typeof youtubeCaptions === "boolean" ? youtubeCaptions : empty.youtubeCaptions
}

export const setYoutubeCaptions = async (youtubeCaptions: boolean): Promise<void> => {
  await browser.storage.local.set({ youtubeCaptions })
}

/** How subtitles show until the settings are read. */
export const DEFAULT_SUBTITLE_SETTINGS: SubtitleSettings = empty.subtitles

/** The storage keys of the subtitle settings, to reload when one changes. */
export const SUBTITLE_KEYS = [
  "subtitlePrevious",
  "subtitleSlide",
  "subtitleCalm",
  "subtitlePosition",
  "subtitleScale",
  "subtitleStyles",
  "subtitleLongLines",
]

export const getSubtitleSettings = async (): Promise<SubtitleSettings> => {
  const {
    subtitlePrevious,
    subtitleSlide,
    subtitleCalm,
    subtitlePosition,
    subtitleScale,
    subtitleStyles,
    subtitleLongLines,
  } = await browser.storage.local.get(SUBTITLE_KEYS)
  return {
    previous: typeof subtitlePrevious === "boolean" ? subtitlePrevious : empty.subtitles.previous,
    slide: typeof subtitleSlide === "boolean" ? subtitleSlide : empty.subtitles.slide,
    calm: typeof subtitleCalm === "boolean" ? subtitleCalm : empty.subtitles.calm,
    position:
      typeof subtitlePosition === "string" && subtitlePositions.includes(subtitlePosition)
        ? (subtitlePosition as SubtitlePosition)
        : empty.subtitles.position,
    scale:
      typeof subtitleScale === "number" && SUBTITLE_SCALES.includes(subtitleScale)
        ? subtitleScale
        : empty.subtitles.scale,
    styles: typeof subtitleStyles === "boolean" ? subtitleStyles : empty.subtitles.styles,
    longLines: typeof subtitleLongLines === "boolean" ? subtitleLongLines : empty.subtitles.longLines,
  }
}

export const setSubtitleLongLines = async (subtitleLongLines: boolean): Promise<void> => {
  await browser.storage.local.set({ subtitleLongLines })
}

export const setSubtitleStyles = async (subtitleStyles: boolean): Promise<void> => {
  await browser.storage.local.set({ subtitleStyles })
}

export const setSubtitlePrevious = async (subtitlePrevious: boolean): Promise<void> => {
  await browser.storage.local.set({ subtitlePrevious })
}

export const setSubtitleSlide = async (subtitleSlide: boolean): Promise<void> => {
  await browser.storage.local.set({ subtitleSlide })
}

export const setSubtitleCalm = async (subtitleCalm: boolean): Promise<void> => {
  await browser.storage.local.set({ subtitleCalm })
}

export const setSubtitlePosition = async (subtitlePosition: SubtitlePosition): Promise<void> => {
  await browser.storage.local.set({ subtitlePosition })
}

export const setSubtitleScale = async (subtitleScale: number): Promise<void> => {
  await browser.storage.local.set({ subtitleScale })
}

/** Whether the extension shows the subtitles of videos on other sites, from the tracks they give the browser. */
export const getVideoSubtitles = async (): Promise<boolean> => {
  const { videoSubtitles } = await browser.storage.local.get("videoSubtitles")
  return typeof videoSubtitles === "boolean" ? videoSubtitles : empty.videoSubtitles
}

export const setVideoSubtitles = async (videoSubtitles: boolean): Promise<void> => {
  await browser.storage.local.set({ videoSubtitles })
}

/** Sites with code of their own for their subtitles, each with its switch. */
export type SubtitleSite = "ard" | "zdf" | "arte" | "rtve" | "nhk" | "dw"

/** The storage key of `site`'s switch. */
export const siteSubtitlesKey = (site: SubtitleSite): string => `${site}Subtitles`

/** Whether the extension shows `site`'s subtitles in place of its own. On until the viewer turns it off. */
export const getSiteSubtitles = async (site: SubtitleSite): Promise<boolean> => {
  const key = siteSubtitlesKey(site)
  const value = (await browser.storage.local.get(key))[key]
  return typeof value === "boolean" ? value : true
}

export const setSiteSubtitles = async (site: SubtitleSite, on: boolean): Promise<void> => {
  await browser.storage.local.set({ [siteSubtitlesKey(site)]: on })
}

export const getTheme = async (): Promise<Theme> => {
  const { theme } = await browser.storage.local.get("theme")
  return typeof theme === "string" && themes.includes(theme) ? (theme as Theme) : empty.theme
}

export const setTheme = async (theme: Theme): Promise<void> => {
  await browser.storage.local.set({ theme })
}

export const getMarkStyle = async (): Promise<MarkStyle> => {
  const { markStyle } = await browser.storage.local.get("markStyle")
  return typeof markStyle === "string" && markStyles.includes(markStyle)
    ? (markStyle as MarkStyle)
    : empty.markStyle
}

export const setMarkStyle = async (markStyle: MarkStyle): Promise<void> => {
  await browser.storage.local.set({ markStyle })
}

/** Whether a looked-up word gets its stress or vowel marks on the page, as `руки́` for `руки`. */
export const getWordMarks = async (): Promise<boolean> => {
  const { wordMarks } = await browser.storage.local.get("wordMarks")
  return typeof wordMarks === "boolean" ? wordMarks : empty.wordMarks
}

export const setWordMarks = async (wordMarks: boolean): Promise<void> => {
  await browser.storage.local.set({ wordMarks })
}

/** Until one is picked, phones start larger, as their popover looked small. */
const startingTextScale = (): number =>
  matchMedia("(hover: none) and (pointer: coarse)").matches ? 1.15 : empty.textScale

/** One of `TEXT_SCALES`. */
export const getTextScale = async (): Promise<number> => {
  const { textScale } = await browser.storage.local.get("textScale")
  return typeof textScale === "number" && TEXT_SCALES.includes(textScale) ? textScale : startingTextScale()
}

export const setTextScale = async (textScale: number): Promise<void> => {
  await browser.storage.local.set({ textScale })
}

/** One of `PAD_TEXT_SCALES`. */
export const getPadTextScale = async (): Promise<number> => {
  const { padTextScale } = await browser.storage.local.get("padTextScale")
  return typeof padTextScale === "number" && PAD_TEXT_SCALES.includes(padTextScale)
    ? padTextScale
    : empty.padTextScale
}

export const setPadTextScale = async (padTextScale: number): Promise<void> => {
  await browser.storage.local.set({ padTextScale })
}
