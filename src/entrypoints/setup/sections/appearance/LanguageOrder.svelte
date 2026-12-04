<script lang="ts">
  import { onMount, tick } from "svelte"
  import { flip } from "svelte/animate"
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical"
  import { Input } from "$lib/components/ui/input"
  import type { BoundRoute } from "$lib/dict"
  import { chipNames, languageName, pairName } from "$lib/languages"
  import { getChipNames, setChipName, setLanguageOrder, type ChipNames } from "$lib/storage"
  import { LANGUAGE_KEYS, orderedLanguages } from "./languages"
  import { dropIndex, moved } from "./reorder"

  /** `onload` runs once the languages are first read, so the settings around the list can show with it. */
  let { onload }: { onload?: () => void } = $props()

  const FLIP_MS = 150

  /** Keys of the bound routes in the order the popover shows them, with the paused ones in their place too. */
  let order = $state.raw<Array<string>>([])
  let routes = $state.raw<Map<string, BoundRoute>>(new Map())
  let paused = $state.raw<Array<string>>([])
  /** The names the user gave. */
  let given = $state.raw<ChipNames>({})
  let list = $state<HTMLElement>()
  const shownRoutes = $derived(order.flatMap((code) => routes.get(code) ?? []))
  /** As the popover's footer numbers them in this order, which a name the user gives replaces. */
  const numbered = $derived(chipNames(shownRoutes, {}))
  /** Pairs on more than one server, whose rows name the server. */
  const shared = $derived(
    new Set(
      shownRoutes
        .filter((route, _, all) => all.some((other) => other !== route && other.lang === route.lang))
        .map(({ lang }) => lang),
    ),
  )
  /** `grab` is where the item was pressed, from its top. `lift` moves it from its place to under the pointer. */
  let drag = $state<{ code: string; pointer: number; grab: number; lift: number }>()

  const load = async () => {
    const [next, names] = await Promise.all([orderedLanguages(), getChipNames()])
    order = next.order.map(({ key }) => key)
    routes = new Map(next.order.map((route) => [route.key, route]))
    paused = next.paused
    given = names
    onload?.()
  }

  const rename = (route: BoundRoute, name: string) => {
    given = { ...given, [route.url]: { ...given[route.url], [route.lang]: name.trim() } }
    void setChipName(route, name)
  }

  onMount(() => {
    void load()
    // Adding a server or a language changes the list, from this tab or another.
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && drag === undefined && LANGUAGE_KEYS.some((key) => key in changes)) {
        void load()
      }
    }
    browser.storage.onChanged.addListener(onChanged)
    return () => browser.storage.onChanged.removeListener(onChanged)
  })

  const save = (next: Array<string>) => {
    order = next
    void setLanguageOrder(next)
  }

  const handleOf = (code: string) => list?.querySelector<HTMLElement>(`[data-handle="${CSS.escape(code)}"]`)
  const itemOf = (code: string) =>
    list?.querySelector<HTMLElement>(`li[data-code="${CSS.escape(code)}"]`) ?? undefined

  /** The pointer's height in the list. */
  const pointerY = (event: PointerEvent, target: HTMLElement) =>
    event.clientY - target.getBoundingClientRect().top

  const onPointerDown = (event: PointerEvent, code: string) => {
    const item = itemOf(code)
    if (list === undefined || item === undefined || (event.pointerType === "mouse" && event.button !== 0)) {
      return
    }
    event.preventDefault()
    drag = { code, pointer: event.pointerId, grab: pointerY(event, list) - item.offsetTop, lift: 0 }
    // On the list, since moving the item moves its handle, which would lose the capture.
    list.setPointerCapture(event.pointerId)
  }

  const onPointerMove = async (event: PointerEvent) => {
    const item = drag === undefined ? undefined : itemOf(drag.code)
    if (drag === undefined || list === undefined || item === undefined || event.pointerId !== drag.pointer) {
      return
    }
    const top = pointerY(event, list) - drag.grab
    // From the layout, which the slide animation's transforms leave alone, so the target does not flicker.
    const middles = [...list.children]
      .filter((other): other is HTMLElement => other instanceof HTMLElement && other !== item)
      .map((other) => other.offsetTop + other.offsetHeight / 2)
    const next = moved(order, drag.code, dropIndex(middles, top + item.offsetHeight / 2))
    if (next.join() !== order.join()) {
      order = next
      await tick()
    }
    if (drag !== undefined) {
      drag.lift = top - item.offsetTop
    }
  }

  const endDrag = (event: PointerEvent) => {
    if (drag !== undefined && event.pointerId === drag.pointer) {
      drag = undefined
      save(order)
    }
  }

  const onKeyDown = async (event: KeyboardEvent, code: string) => {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0
    const index = order.indexOf(code) + step
    if (step === 0 || index < 0 || index >= order.length) {
      return
    }
    event.preventDefault()
    save(moved(order, code, index))
    // Moving the item takes the focus off its handle.
    await tick()
    handleOf(code)?.focus()
  }
</script>

{#if order.length > 1}
  <div class="flex flex-col gap-3 p-4">
    <div class="flex flex-col gap-0.5">
      <p class="text-sm font-medium">Language order</p>
      <p class="text-muted-foreground text-sm">
        The order of the languages at the bottom of the popover, and the names they have there. A language on
        several servers asks the next one when the one before has no entry.
      </p>
    </div>
    <ol
      bind:this={list}
      class="relative flex flex-col gap-1.5"
      aria-label="Language order"
      onpointermove={onPointerMove}
      onpointerup={endDrag}
      onpointercancel={endDrag}
    >
      {#each order as code (code)}
        {@const dragged = drag?.code === code}
        {@const route = routes.get(code)}
        <li
          data-code={code}
          animate:flip={{ duration: dragged ? 0 : FLIP_MS }}
          style:transform={dragged ? `translateY(${drag?.lift ?? 0}px)` : undefined}
          class={[
            "bg-background flex items-center gap-2 rounded-md border py-1.5 pr-2 pl-1 text-sm",
            dragged ? "border-ring relative z-10 shadow-md" : "transition-transform",
          ]}
        >
          <button
            type="button"
            data-handle={code}
            class={[
              "text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-7 shrink-0 touch-none items-center justify-center rounded-sm outline-none focus-visible:ring-2",
              dragged ? "cursor-grabbing" : "cursor-grab",
            ]}
            aria-label="Move {route === undefined ? code : pairName(route.lang)}"
            title="Drag, or press ↑ and ↓, to move"
            onpointerdown={(event) => onPointerDown(event, code)}
            onkeydown={(event) => void onKeyDown(event, code)}
          >
            <GripVerticalIcon class="size-4" />
          </button>
          {#if route !== undefined}
            {@const [from = route.lang, into = ""] = route.lang.split("_")}
            <span class="flex min-w-0 flex-1 flex-col py-0.5">
              <!-- Geist draws the arrow low, under the middle of the capitals beside it. -->
              <span class="truncate"
                >{languageName(from)} <span class="relative -top-[0.17em]">→</span> {languageName(into)}</span
              >
              {#if shared.has(route.lang) || paused.includes(code)}
                <span class="text-muted-foreground truncate text-xs leading-tight">
                  {[
                    shared.has(route.lang) && route.serverName,
                    paused.includes(code) && "Paused until its server is fixed",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              {/if}
            </span>
            <Input
              class="h-7 w-24 shrink-0 text-xs"
              value={given[route.url]?.[route.lang] ?? ""}
              placeholder={numbered.get(code) ?? code}
              maxlength={24}
              aria-label="Name of {pairName(route.lang)} from {route.serverName} at the bottom of the popover"
              title="The name at the bottom of the popover. Leave it empty for the numbered one."
              onchange={(event) => rename(route, event.currentTarget.value)}
            />
          {/if}
        </li>
      {/each}
    </ol>
  </div>
{/if}
