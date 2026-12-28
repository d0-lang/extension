import type { ContextSending, CreditSource, ServerIssue } from "$lib/storage"

export type DialogState = "closed" | "add-open" | "review-open" | "saving"

export type ServerRow = {
  url: string
  name: string
  /** Mapped to this server, offered or not. */
  languages: Array<string>
  /** Every pair the server lists, mapped or not. */
  offered: Array<string>
  /** Mapped languages the server stopped listing. Lookups skip them. */
  unoffered: Array<string>
  issue: ServerIssue["kind"] | undefined
  /** Nothing was accepted for it yet, as when it moved off this computer. */
  unreviewed: boolean
  /** Accepted without a privacy policy or terms, and not on this computer. */
  testing: boolean
  /** Runs on this computer. */
  local: boolean
  /** Unset when the server does not take sentences at all. */
  context: ContextSending | undefined
  sources: Array<CreditSource>
}
