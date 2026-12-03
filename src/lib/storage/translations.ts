/** The translation picked last on each YouTube channel, which the channel's next video starts with. */

/** Channel id → language of the creator track shown as the translation. A channel left out shows none. */
export type YoutubeTranslations = Record<string, string>

const empty = {
  youtubeTranslations: {} as YoutubeTranslations,
}

export const getYoutubeTranslations = async (): Promise<YoutubeTranslations> => {
  const { youtubeTranslations } = await browser.storage.local.get("youtubeTranslations")
  return youtubeTranslations !== null &&
    typeof youtubeTranslations === "object" &&
    !Array.isArray(youtubeTranslations)
    ? Object.fromEntries(
        Object.entries(youtubeTranslations).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      )
    : empty.youtubeTranslations
}

/** Keeps `lang` for `channel`, or forgets the channel's when `undefined`. */
export const setYoutubeTranslation = async (channel: string, lang: string | undefined): Promise<void> => {
  const { [channel]: _old, ...rest } = await getYoutubeTranslations()
  await browser.storage.local.set({
    youtubeTranslations: lang === undefined ? rest : { ...rest, [channel]: lang },
  })
}
