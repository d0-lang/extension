/** The part of a pad's `id` that names it. Firefox puts its numbers in front, and Chromium adds them in brackets. */
export const padName = (id: string): string =>
  id
    .replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, "")
    .replace(/\s*\([^()]*(?:STANDARD GAMEPAD|Vendor:)[^()]*\)\s*$/, "")
    .trim() || "Gamepad"
