<script lang="ts">
  import { onMount } from "svelte"
  import { prefersReducedMotion } from "svelte/motion"
  import { slide } from "svelte/transition"
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis"
  import FileTextIcon from "@lucide/svelte/icons/file-text"
  import PencilIcon from "@lucide/svelte/icons/pencil"
  import PauseIcon from "@lucide/svelte/icons/pause"
  import PlusIcon from "@lucide/svelte/icons/plus"
  import ShieldAlertIcon from "@lucide/svelte/icons/shield-alert"
  import Trash2Icon from "@lucide/svelte/icons/trash-2"
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
  import { Button } from "$lib/components/ui/button"
  import Keycap from "$lib/components/Keycap.svelte"
  import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
  } from "$lib/components/ui/context-menu"
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
  } from "$lib/components/ui/dropdown-menu"
  import { pairName } from "$lib/languages"
  import { groupByTarget, sourceName } from "../languages"
  import { PUBLIC_SERVER } from "../public-server"
  import type { ContextSending, ServerIssue } from "$lib/storage"
  import { ServerSetup } from "../ServerSetup.svelte"
  import RemoveDialog from "./RemoveDialog.svelte"
  import SectionTitle from "../../../layout/SectionTitle.svelte"
  import SourceCredits from "./SourceCredits.svelte"
  import ServerDialog from "./ServerDialog.svelte"

  const servers = new ServerSetup()

  /** Red only for a change that may be an attack. A broken answer is a fault, and new policies are only to read. */
  const issueText = {
    identity: {
      icon: ShieldAlertIcon,
      title: "The server's secret key changed",
      text: "Lookups are paused until you check why.",
      action: "Review",
      tone: {
        strip: "bg-destructive/10",
        icon: "bg-destructive/15 text-destructive",
        title: "text-destructive",
      },
    },
    broken: {
      icon: TriangleAlertIcon,
      title: "The server sent a wrong signature",
      text: "The server may be broken, or something on the way changed its reply. Lookups are paused until it signs correctly again.",
      action: "Check again",
      tone: { strip: "bg-warning/10", icon: "bg-warning/15 text-warning", title: "text-warning" },
    },
    legal: {
      icon: FileTextIcon,
      title: "The server's privacy policy or terms changed",
      text: "Read what changed, then lookups resume.",
      action: "Review",
      tone: { strip: "bg-link/10", icon: "bg-link/15 text-link", title: "" },
    },
  } satisfies Record<ServerIssue["kind"], unknown>

  const issueOf = (kind: ServerIssue["kind"], unreviewed: boolean) =>
    kind === "legal" && unreviewed
      ? {
          ...issueText.legal,
          title: "This server waits for your review",
          text: "It may have moved off this computer. Check its address and privacy, then lookups resume.",
        }
      : issueText[kind]

  const contextText: Record<ContextSending, string> = {
    all: "Gets sentences from all sites",
    unblocked: "Gets sentences, except from private places",
    none: "Gets no sentences",
  }

  /** Languages a card shows before folding the rest away. */
  const FOLDED_LANGUAGES = 8
  /** Folding away fewer than this many would save less than the button takes. */
  const MIN_FOLDED_AWAY = 3

  const motion = $derived(prefersReducedMotion.current ? 0 : 200)

  /** Opens or closes a card's space as it fades, so the cards around it move with it instead of under it. */
  const unfold = (node: Element) => {
    const { css, ...rest } = slide(node, { duration: motion })
    return { ...rest, css: (t: number, u: number) => `${css?.(t, u)}; opacity: ${t}` }
  }

  /** One height for languages and the button after them, so a row does not grow when the button joins it. */
  const chip = "inline-flex h-6 items-center rounded-full px-2.5 text-xs"

  /** Server URLs whose cards show every language. */
  let unfolded = $state<Record<string, boolean>>({})

  const folds = (languages: ReadonlyArray<string>): boolean =>
    languages.length - FOLDED_LANGUAGES >= MIN_FOLDED_AWAY

  /** The groups a card shows, cut after the first few languages while it is folded. */
  const shownGroups = (languages: ReadonlyArray<string>, folded: boolean) => {
    let left = folded ? FOLDED_LANGUAGES : languages.length
    return groupByTarget(languages)
      .map((group) => {
        const pairs = group.pairs.slice(0, left)
        left -= pairs.length
        return { ...group, pairs }
      })
      .filter((group) => group.pairs.length > 0)
  }

  onMount(() => {
    void servers.load().then(() => {
      // A popover's link names the server to review in the address. It opens once, not on every reload.
      const review = new URLSearchParams(location.search).get("review")
      if (review === null) {
        return
      }
      history.replaceState(null, "", location.pathname + location.hash)
      const row = servers.rows.find(({ url }) => url === review)
      if (row !== undefined) {
        servers.openEdit(row)
      }
    })
    return servers.watch()
  })
</script>

<section class="flex max-w-2xl flex-col gap-5">
  <SectionTitle title="Servers">
    {#if servers.loaded && servers.rows.length > 0}
      <Button size="sm" onclick={servers.openAdd}>
        <PlusIcon />
        Add
      </Button>
    {/if}
  </SectionTitle>
  {#if !servers.loaded}
    <!-- Nothing until storage answers, so the screen for no servers does not flash. -->
  {:else if servers.rows.length === 0}
    <div class="flex flex-col items-center gap-4 rounded-xl border border-dashed p-6 text-center">
      <div class="flex flex-col gap-1">
        <h2 class="text-lg font-semibold">Add a dictionary server to start</h2>
        <p class="text-muted-foreground text-sm">
          Words are looked up on servers you choose. Nothing is sent anywhere until you add one.
        </p>
      </div>
      <Button onclick={servers.openAdd}>
        <PlusIcon />
        Add server
      </Button>
      <ol class="mt-2 grid w-full gap-3 text-left sm:grid-cols-3">
        <li class="bg-muted/50 flex flex-col gap-1 rounded-lg p-3">
          <p class="flex items-baseline gap-2 text-sm font-medium">
            <span class="text-muted-foreground tabular-nums">1</span>Connect
          </p>
          <p class="text-muted-foreground text-sm">Pick {PUBLIC_SERVER.name}, or paste a server's address.</p>
        </li>
        <li class="bg-muted/50 flex flex-col gap-1 rounded-lg p-3">
          <p class="flex items-baseline gap-2 text-sm font-medium">
            <span class="text-muted-foreground tabular-nums">2</span>Pick languages
          </p>
          <p class="text-muted-foreground text-sm">Choose which pairs this server answers.</p>
        </li>
        <li class="bg-muted/50 flex flex-col gap-1 rounded-lg p-3">
          <p class="flex items-baseline gap-2 text-sm font-medium">
            <span class="text-muted-foreground tabular-nums">3</span>Look up
          </p>
          <p class="text-muted-foreground text-sm">
            Hold <Keycap>Alt</Keycap> over a word, or right-click and choose Look up.
          </p>
        </li>
      </ol>
    </div>
  {:else}
    <ul class="-mb-3 flex flex-col">
      {#each servers.rows as row (row.url)}
        <!-- Padding, not a gap, so the space between cards closes with the card. -->
        <li class="pb-3" transition:unfold>
          <ContextMenu>
            <ContextMenuTrigger
              class={[
                "flex flex-col gap-3 rounded-lg border p-4 select-text",
                row.issue === "identity" && "border-destructive/50",
              ]}
            >
              <div class="flex items-start gap-3">
                <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p class="text-lg leading-snug font-semibold wrap-anywhere">{row.name}</p>
                    {#if row.issue !== undefined}
                      <span
                        class={[
                          "flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
                          issueText[row.issue].tone.icon,
                        ]}
                      >
                        <PauseIcon class="size-3" />Paused
                      </span>
                    {/if}
                    {#if row.testing}
                      <span class="bg-warning/15 text-warning rounded-full px-2 py-0.5 text-xs font-medium"
                        >Testing</span
                      >
                    {/if}
                    {#if row.local}
                      <span
                        class="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium"
                        >On this computer</span
                      >
                    {/if}
                  </div>
                  <p class="text-muted-foreground truncate font-mono text-xs">{row.url}</p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    {#snippet child({ props })}
                      <Button {...props} variant="ghost" size="icon-sm" aria-label="Actions for {row.name}">
                        <EllipsisIcon />
                      </Button>
                    {/snippet}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" class="min-w-40">
                    <DropdownMenuItem onSelect={() => servers.openEdit(row)}>
                      <PencilIcon />
                      Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => servers.askRemove(row)}>
                      <Trash2Icon />
                      Remove
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {#if row.issue !== undefined}
                {@const issue = issueOf(row.issue, row.unreviewed)}
                <div
                  class={[
                    "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-3 py-2.5",
                    issue.tone.strip,
                  ]}
                >
                  <span class={["grid size-7 shrink-0 place-items-center rounded-full", issue.tone.icon]}>
                    <issue.icon class="size-4" />
                  </span>
                  <div class="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                    <p class={["font-medium", issue.tone.title]}>{issue.title}</p>
                    <p class="text-muted-foreground">{issue.text}</p>
                  </div>
                  <Button
                    variant={row.issue === "identity" ? "default" : "outline"}
                    size="xs"
                    onclick={() => servers.openEdit(row)}
                  >
                    {issue.action}
                  </Button>
                </div>
              {/if}
              {#if row.languages.length === 0}
                <p class="text-muted-foreground text-sm">No languages selected</p>
              {:else}
                {@const folded = folds(row.languages) && unfolded[row.url] !== true}
                {@const groups = shownGroups(row.languages, folded)}
                <div class="flex flex-col gap-2">
                  {#each groups as group, groupIndex (group.into)}
                    <div class="flex flex-col gap-1.5">
                      <p class="text-muted-foreground text-xs">Into {group.into}</p>
                      <ul class="flex flex-wrap gap-1.5">
                        {#each group.pairs as lang (lang)}
                          {@const unoffered = row.unoffered.includes(lang)}
                          <li
                            class={[chip, "bg-muted", unoffered && "text-muted-foreground line-through"]}
                            title={unoffered
                              ? `${pairName(lang)}: no longer offered by this server`
                              : pairName(lang)}
                          >
                            {sourceName(lang)}
                          </li>
                        {/each}
                        {#if groupIndex === groups.length - 1 && folds(row.languages)}
                          <li class="flex">
                            <button
                              type="button"
                              class={[
                                chip,
                                "text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer border",
                              ]}
                              onclick={() => (unfolded[row.url] = folded)}
                            >
                              {folded ? `+${row.languages.length - FOLDED_LANGUAGES} more` : "Show less"}
                            </button>
                          </li>
                        {/if}
                      </ul>
                    </div>
                  {/each}
                </div>
              {/if}
              {#if row.context !== undefined}
                <p class="text-muted-foreground text-sm">
                  <a href="#privacy" class="hover:text-foreground underline-offset-3 hover:underline"
                    >{contextText[row.context]}</a
                  >
                </p>
              {/if}
              {#if row.sources.length > 0}
                <div class="text-sm">
                  <SourceCredits sources={row.sources} offered={row.offered} />
                </div>
              {/if}
            </ContextMenuTrigger>
            <ContextMenuContent class="min-w-40">
              <ContextMenuItem onSelect={() => servers.openEdit(row)}>
                <PencilIcon />
                Edit
              </ContextMenuItem>
              <ContextMenuItem variant="destructive" onSelect={() => servers.askRemove(row)}>
                <Trash2Icon />
                Remove
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        </li>
      {/each}
    </ul>
  {/if}
</section>

{#if servers.dialogState !== "closed"}
  <ServerDialog setup={servers} />
{/if}

<RemoveDialog setup={servers} />
