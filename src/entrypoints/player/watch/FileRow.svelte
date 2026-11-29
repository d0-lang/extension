<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check"
  import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical"
  import LanguagesIcon from "@lucide/svelte/icons/languages"
  import XIcon from "@lucide/svelte/icons/x"
  import { keepFocus } from "./keys"
  import { ITEM } from "./menu"

  /** A subtitle file in the menu, with what can be done to it under its dots, which a right-click opens too. */
  let {
    name,
    language,
    showing,
    actions,
    onPick,
    onActions,
    onLanguage,
    onRemove,
  }: {
    name: string
    language: string
    showing: boolean
    /** Whether the file's actions are open. */
    actions: boolean
    onPick: () => void
    onActions: (open: boolean) => void
    onLanguage: () => void
    onRemove: () => void
  } = $props()
</script>

<div
  class="relative flex items-stretch gap-0.5"
  role="none"
  oncontextmenu={(event) => {
    event.preventDefault()
    onActions(true)
  }}
>
  <button
    type="button"
    role="menuitemradio"
    aria-checked={showing}
    class={[ITEM, "min-w-0 flex-1"]}
    title={name}
    onmousedown={keepFocus}
    onclick={onPick}
  >
    <CheckIcon class={["size-4 shrink-0", !showing && "invisible"]} />
    <span class="flex min-w-0 flex-col">
      <span class="font-medium">{language}</span>
      <span class="truncate text-xs opacity-60">{name}</span>
    </span>
  </button>
  <button
    type="button"
    data-file-actions
    class="flex w-8 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-white/15"
    aria-label="Options for {name}"
    aria-haspopup="menu"
    aria-expanded={actions}
    onmousedown={keepFocus}
    onclick={() => onActions(!actions)}
  >
    <EllipsisVerticalIcon class="size-4" />
  </button>
  {#if actions}
    <div
      role="menu"
      data-file-actions
      {@attach (node: HTMLElement) => node.scrollIntoView({ block: "nearest" })}
      class="absolute top-0 right-9 z-10 flex w-48 flex-col rounded-lg bg-neutral-800 p-1 shadow-lg ring-1 ring-white/15"
    >
      <button type="button" role="menuitem" class={ITEM} onmousedown={keepFocus} onclick={onLanguage}>
        <LanguagesIcon class="size-4 shrink-0" />
        Change language…
      </button>
      <button type="button" role="menuitem" class={ITEM} onmousedown={keepFocus} onclick={onRemove}>
        <XIcon class="size-4 shrink-0" />
        Remove
      </button>
    </div>
  {/if}
</div>
