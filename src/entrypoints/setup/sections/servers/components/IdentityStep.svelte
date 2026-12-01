<script lang="ts">
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link"
  import ShieldAlertIcon from "@lucide/svelte/icons/shield-alert"
  import { Button } from "$lib/components/ui/button"
  import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "$lib/components/ui/dialog"
  import { HandshakeSession } from "../HandshakeSession.svelte"

  let {
    session,
    name,
    onExplain,
    onTrust,
    onCancel,
  }: {
    session: HandshakeSession
    name: string | undefined
    onExplain: () => void
    onTrust: () => void
    onCancel: () => void
  } = $props()

  /** Pages from the last verified meta, so a server posing as this one cannot list its own. */
  const pages = $derived(
    (session.identityUrls ?? []).map((href) => {
      const parsed = URL.parse(href)
      return {
        href,
        host: parsed?.host ?? href,
        path: parsed === null ? "" : `${parsed.pathname}${parsed.search}`.replace(/^\/$/, ""),
      }
    }),
  )

  // The dialog is often open already, so its own focus on open never reaches this step.
  let keep = $state<HTMLElement | null>(null)
  $effect(() => {
    keep?.focus()
  })
</script>

<DialogHeader>
  <span class="bg-destructive/15 text-destructive mb-1 grid size-10 place-items-center rounded-full">
    <ShieldAlertIcon class="size-5" />
  </span>
  <DialogTitle class="pr-6 leading-snug wrap-anywhere">
    {name === undefined ? "This server's secret key changed" : `${name}'s secret key changed`}
  </DialogTitle>
  <DialogDescription>
    Lookups to it are paused until you decide.
    <button
      type="button"
      class="text-link cursor-pointer underline-offset-3 hover:underline focus-visible:underline"
      onclick={onExplain}>What this means</button
    >
  </DialogDescription>
</DialogHeader>

{#if pages.length > 0}
  <div class="flex flex-col gap-2">
    <p>Check its news for a post about a new key:</p>
    {#each pages as page (page.href)}
      <a
        class="hover:bg-muted/50 flex items-center gap-3 rounded-lg border px-3 py-2"
        href={page.href}
        target="_blank"
        rel="noreferrer"
      >
        <span class="flex min-w-0 flex-col">
          <span class="font-medium wrap-anywhere">{page.host}</span>
          {#if page.path !== ""}
            <span class="text-muted-foreground truncate font-mono text-xs">{page.path}</span>
          {/if}
        </span>
        <ExternalLinkIcon class="text-muted-foreground ml-auto size-4 shrink-0" />
      </a>
    {/each}
    <p class="text-muted-foreground">Found one? Trust the new key. Not sure? Keep it paused.</p>
  </div>
{:else}
  <p>
    It lists no news page to check this on. Trust the new key only if you run this server, or the people who
    do told you about it.
  </p>
{/if}

<DialogFooter class="py-2">
  <Button
    variant="outline"
    class="border-destructive/40 text-destructive hover:text-destructive dark:border-destructive/40"
    disabled={session.identityLock.locked || session.connecting}
    onclick={onTrust}
  >
    {#if session.identityLock.locked}
      Trust new key ({session.identityLock.seconds})
    {:else}
      {session.connecting ? "Connecting…" : "Trust new key"}
    {/if}
  </Button>
  <Button bind:ref={keep} onclick={onCancel}>Keep paused</Button>
</DialogFooter>
