/** Lines of subtitle text, and the wide characters that join them without a space. */
import type { Styled } from "./rows"

/** East Asian wide and fullwidth characters. */
export const WIDE =
  /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/u

/** What joins two lines: a space, or nothing between two wide characters. */
export const joint = (before: string, after: string): string =>
  WIDE.test(before.at(-1) ?? "") && WIDE.test(after[0] ?? "") ? "" : " "

/** Joins text across a line break. */
export const joinLines = (text: string): string =>
  text.replace(
    /(.?)[^\S\n]*\n\s*(.?)/gu,
    (_, before: string, after: string) => before + joint(before, after) + after,
  )

/** A line that starts a new speaker's turn, like `- Yes` or `>> Yes`. */
const TURN = /^\s*(?:[-‐–—]|>>)/u

/**
 * `styled` on one line, for the overlay to wrap to the player's width. Each line break becomes what `joint` puts
 * there, and the styles and readings after it move with their text. A line starting a speaker's turn keeps its break.
 */
export const oneLine = (styled: Styled): Styled => {
  const [first = "", ...rest] = styled.text.split("\n")
  if (rest.length === 0) {
    return styled
  }
  let text = first
  /** Each break, where it was, and how many characters fewer come after it in all. */
  const shifts: Array<{ at: number; by: number }> = []
  let at = first.length
  let by = 0
  for (const line of rest) {
    const glue = TURN.test(line) ? "\n" : joint(text, line)
    by += 1 - glue.length
    shifts.push({ at, by })
    text += glue + line
    at += 1 + line.length
  }
  const moved = (offset: number): number => offset - (shifts.findLast((shift) => shift.at < offset)?.by ?? 0)
  const move = <T extends { from: number; to: number }>(run: T): T => ({
    ...run,
    from: moved(run.from),
    to: moved(run.to),
  })
  return { text, styles: styled.styles?.map(move), ruby: styled.ruby?.map(move) }
}
