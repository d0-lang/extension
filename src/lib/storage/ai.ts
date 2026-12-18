/** Sorting kept words with an AI chat: how many words go in one prompt, and whether to offer a report on its fixes. */

export const AI_KEYS = ["aiPromptWords", "aiAskReport"]

/** Enough for a usual batch, and few enough that a chat's answer is rarely cut off. */
export const DEFAULT_PROMPT_WORDS = 100

export const MAX_PROMPT_WORDS = 1000

export const getAiPromptWords = async (): Promise<number> => {
  const { aiPromptWords } = await browser.storage.local.get("aiPromptWords")
  return Number.isInteger(aiPromptWords) &&
    (aiPromptWords as number) >= 1 &&
    (aiPromptWords as number) <= MAX_PROMPT_WORDS
    ? (aiPromptWords as number)
    : DEFAULT_PROMPT_WORDS
}

export const setAiPromptWords = async (aiPromptWords: number): Promise<void> => {
  await browser.storage.local.set({ aiPromptWords })
}

/** Whether sending a card on the AI's word asks to report the word the dictionary gave instead. */
export const getAiAskReport = async (): Promise<boolean> => {
  const { aiAskReport } = await browser.storage.local.get("aiAskReport")
  return typeof aiAskReport === "boolean" ? aiAskReport : true
}

export const setAiAskReport = async (aiAskReport: boolean): Promise<void> => {
  await browser.storage.local.set({ aiAskReport })
}
