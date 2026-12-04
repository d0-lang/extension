/** The order the user dragged their languages into, and the names they gave them, for the popover's footer. */
import { updateServers } from "./lock"
import type { Route } from "./routes"
import type { LanguagePair } from "./servers"

/** Server URL → pair → the name its footer button shows instead of the numbered one. */
export type ChipNames = Record<string, Record<LanguagePair, string>>

const empty = {
  languageOrder: [] as Array<string>,
  chipNames: {} as ChipNames,
}

/** Route keys. Ones stored before a pair could be on several servers are bare pairs. */
export const getLanguageOrder = async (): Promise<Array<string>> => {
  const { languageOrder } = await browser.storage.local.get("languageOrder")
  return Array.isArray(languageOrder) && languageOrder.every((code) => typeof code === "string")
    ? languageOrder
    : empty.languageOrder
}

export const setLanguageOrder = async (languageOrder: Array<string>): Promise<void> => {
  await browser.storage.local.set({ languageOrder })
}

export const getChipNames = async (): Promise<ChipNames> => {
  const { chipNames } = await browser.storage.local.get("chipNames")
  return chipNames !== undefined &&
    chipNames !== null &&
    typeof chipNames === "object" &&
    !Array.isArray(chipNames)
    ? (chipNames as ChipNames)
    : empty.chipNames
}

/** A blank `name` brings the numbered one back. */
export const setChipName = ({ lang, url }: Route, name: string): Promise<void> =>
  updateServers(async () => {
    const chipNames = await getChipNames()
    const { [lang]: _old, ...rest } = chipNames[url] ?? {}
    const named = name.trim() === "" ? rest : { ...rest, [lang]: name.trim() }
    const { [url]: _server, ...others } = chipNames
    await browser.storage.local.set({
      chipNames: Object.keys(named).length === 0 ? others : { ...others, [url]: named },
    })
  })
