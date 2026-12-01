<script lang="ts">
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link"
  import PauseIcon from "@lucide/svelte/icons/pause"
  import ShieldAlertIcon from "@lucide/svelte/icons/shield-alert"
  import { Button } from "$lib/components/ui/button"
  import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "$lib/components/ui/dialog"
  import { HandshakeSession } from "../HandshakeSession.svelte"

  let {
    session,
    name,
    onTrust,
    onCancel,
  }: {
    session: HandshakeSession
    /** Unset when the dialog did not open from a bound server's card. */
    name: string | undefined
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
    {name === undefined ? "This may not be the same server" : `${name} may not be the same server`}
  </DialogTitle>
  <DialogDescription
    >It can no longer prove it's the one you added, so lookups to it are paused.</DialogDescription
  >
</DialogHeader>

<div class="grid grid-cols-2 gap-2">
  <div class="bg-muted/60 flex flex-col gap-0.5 rounded-lg px-3 py-2.5">
    <p class="text-success text-xs font-semibold tracking-wide uppercase">Harmless</p>
    <p>The maintainers replaced their key.</p>
  </div>
  <div class="bg-muted/60 flex flex-col gap-0.5 rounded-lg px-3 py-2.5">
    <p class="text-destructive text-xs font-semibold tracking-wide uppercase">Dangerous</p>
    <p>Someone else took over this address and poses as it.</p>
  </div>
</div>

{#if pages.length > 0}
  <div class="flex flex-col gap-2">
    <p class="font-medium">Tell which one it is</p>
    <ol class="flex flex-col gap-2">
      <li class="flex gap-2.5">
        <span
          class="text-muted-foreground grid size-5 shrink-0 place-items-center rounded-full border text-xs"
          >1</span
        >
        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
          <p>Open a page where its maintainers post news:</p>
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
        </div>
      </li>
      <li class="flex gap-2.5">
        <span
          class="text-muted-foreground grid size-5 shrink-0 place-items-center rounded-full border text-xs"
          >2</span
        >
        <p>Look for a recent post about a new key.</p>
      </li>
      <li class="flex gap-2.5">
        <span
          class="text-muted-foreground grid size-5 shrink-0 place-items-center rounded-full border text-xs"
          >3</span
        >
        <p>Found one? Trust the new key. Didn't? Keep it paused.</p>
      </li>
    </ol>
  </div>
{:else}
  <p class="rounded-lg border border-dashed px-3 py-2.5">
    <span class="font-medium">There's no page to check this on.</span>
    <span class="text-muted-foreground"
      >Trust the new key only if you run this server, or its maintainers told you about the change.</span
    >
  </p>
{/if}

<p class="text-muted-foreground flex gap-2 border-t pt-3">
  <PauseIcon class="mt-0.5 size-4 shrink-0" />
  Keeping it paused is safe. You can come back to this from Servers at any time.
</p>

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
