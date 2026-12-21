<script lang="ts">
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right"
  import type { LegalDocument } from "$lib/dict/legal"
  import { acceptLegal, openServers, type LegalReview } from "$lib/messages"

  /**
   * Asks about a server's changed policies in place of the answer it refused. `again` looks the word up once more:
   * after Accept the server answers it, after Not now it is skipped while paused.
   */
  let { review, again }: { review: LegalReview; again: () => void } = $props()

  const documentName: Record<LegalDocument, string> = {
    privacy: "privacy policy",
    tos: "terms of service",
  }

  const changed = $derived(review.documents.map((document) => documentName[document]).join(" and "))
  let accepting = $state(false)
  /** Set when the policies were no longer the ones waiting, as when settings took care of them first. */
  let failed = $state(false)

  const accept = async () => {
    accepting = true
    const accepted = await acceptLegal(review)
    accepting = false
    if (accepted) {
      again()
    } else {
      failed = true
    }
  }

  const link = (document: LegalDocument) =>
    document === "privacy" ? review.pending?.privacyLink : review.pending?.tosLink
  const change = (document: LegalDocument) =>
    document === "privacy" ? review.pending?.privacyChange : review.pending?.tosChange
</script>

<div class="flex flex-col gap-2 px-2.5 py-2 wrap-anywhere" role="alert">
  {#if review.pending === undefined || review.documents.length === 0}
    <p class="font-medium">{review.serverName} changed its policies</p>
    <p class="text-muted-foreground">Review them in DaDict settings. Lookups to it wait until then.</p>
  {:else}
    <p class="font-medium">{review.serverName} updated its {changed}</p>
    <ul class="flex flex-col gap-1.5">
      {#each review.documents as document (document)}
        {@const text = change(document)}
        {@const href = link(document)}
        <li class="flex flex-col gap-0.5">
          {#if text !== undefined}
            <p><span class="text-muted-foreground">The server says:</span> {text}</p>
          {/if}
          {#if href !== undefined}
            <!-- No referrer, so the server does not learn which page the word was looked up on. -->
            <a class="flex items-baseline self-start text-xs" {href} target="_blank" rel="noreferrer"
              ><span class="underline underline-offset-2">Read the {documentName[document]}</span
              ><ArrowUpRight class="ml-px size-2.5 shrink-0 self-start opacity-60" aria-hidden="true" /></a
            >
          {/if}
        </li>
      {/each}
    </ul>
    <p class="text-muted-foreground">Lookups to it wait until you accept.</p>
    {#if failed}
      <p class="text-destructive">Could not accept them here. Review them in DaDict settings.</p>
    {/if}
  {/if}
  <div class="flex justify-end gap-1.5 pt-0.5">
    <button
      type="button"
      class="hover:bg-accent inline-flex h-7 cursor-pointer items-center rounded-md border px-2.5 text-xs font-medium"
      onclick={again}
    >
      Not now
    </button>
    {#if review.pending === undefined || review.documents.length === 0 || failed}
      <button
        type="button"
        class="bg-primary text-primary-foreground inline-flex h-7 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium hover:opacity-90"
        onclick={openServers}
      >
        Open settings
      </button>
    {:else}
      <button
        type="button"
        class="bg-primary text-primary-foreground inline-flex h-7 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium hover:opacity-90 disabled:cursor-default disabled:opacity-60"
        disabled={accepting}
        onclick={() => void accept()}
      >
        Accept
      </button>
    {/if}
  </div>
</div>
