/** Reading the AI's answer, as pasted back from a chat. */
import { COLUMNS } from "./prompt"

/** One line of the answer by column. A column the line lacks is empty. */
export type AnswerLine = Record<(typeof COLUMNS)[number], string>

const HEADER = /^\s*\|?\s*id\s*[|\t]/i

// The fence that ends the code block, and the `|---|` row under a Markdown table's header.
const FENCE = /^\s*```/
const RULE = /^\s*\|?\s*:?-{3,}/

/**
 * The cells of `line`, split at `delimiter`: pipes, or the tabs a table copied out of a chat becomes. A Markdown
 * table's outer pipes are dropped. Cells past `count` are joined into the last, as a pipe the AI wrote in a note would
 * split it.
 */
const cells = (line: string, delimiter: string, count?: number): Array<string> => {
  const trimmed = line.trim()
  const parts = trimmed.split(delimiter)
  if (delimiter === "|" && trimmed.startsWith("|")) {
    parts.shift()
  }
  if (count !== undefined) {
    while (parts.length > count && parts.at(-1)!.trim() === "") {
      parts.pop()
    }
    if (parts.length > count) {
      parts.splice(count - 1, parts.length, parts.slice(count - 1).join(delimiter))
    }
  }
  return parts.map((cell) => cell.trim())
}

/**
 * The answer's lines by id, from the first line that starts with `id` to the end of its code block. Columns go by the
 * header's names, so their order does not matter. Unset when there is no such header.
 */
export const readAnswer = (text: string): Map<string, AnswerLine> | undefined => {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((line) => HEADER.test(line))
  if (start < 0) {
    return undefined
  }
  // From the header alone, as a note in a table of tabs may hold a pipe.
  const delimiter = lines[start]!.includes("|") ? "|" : "\t"
  const header = cells(lines[start]!, delimiter)
    .filter((name) => name !== "")
    .map((name) => name.toLowerCase())
  const answer = new Map<string, AnswerLine>()
  for (const line of lines.slice(start + 1)) {
    if (FENCE.test(line)) {
      break
    }
    if (line.trim() === "" || RULE.test(line)) {
      continue
    }
    const values = cells(line, delimiter, header.length)
    const read = Object.fromEntries(COLUMNS.map((column) => [column, values[header.indexOf(column)] ?? ""]))
    const found = read as AnswerLine
    if (found.id !== "" && !answer.has(found.id)) {
      answer.set(found.id, found)
    }
  }
  return answer
}
