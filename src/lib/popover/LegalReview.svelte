<script lang="ts">
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right"
  import type { Attachment } from "svelte/attachments"
  import type { LegalDocument } from "$lib/dict/legal"
  import { fadeMore } from "./fade"
  import { acceptLegal, openServers, type LegalReview } from "$lib/messages"

  /**
   * Asks about a server's changed policies in place of the answer it refused. `again` looks the word up once more:
   * after Accept the server answers it, after Not now it is skipped while paused. `scroller` is attached to the part
   * that scrolls.
   */
  let {
    review,
    again,
    scroller,
  }: { review: LegalReview; again: () => void; scroller: Attachment<HTMLElement> } = $props()

  const documentName: Record<LegalDocument, string> = {
    privacy: "Privacy policy",
    tos: "Terms of service",
  }

  const inPopover = $derived(review.pending !== undefined && review.documents.length > 0)
  const summarized = $derived(review.documents.some((document) => change(document) !== undefined))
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
  function change(document: LegalDocument) {
    return document === "privacy" ? review.pending?.privacyChange : review.pending?.tosChange
  }
</script>

<div class="flex min-h-0 flex-col" role="alert">
  <div
    {@attach scroller}
    {@attach fadeMore}
    data-popover-scroll
    class="flex min-h-0 flex-col gap-2.5 overflow-y-auto overscroll-contain px-2.5 pt-2 pb-1 wrap-anywhere"
  >
    <div class="flex flex-col gap-0.5">
      <p class="font-medium">
        {review.serverName}
        {inPopover && review.documents.length === 1
          ? `updated its ${documentName[review.documents[0]!].toLowerCase()}`
          : "updated its policies"}
      </p>
      <p class="text-muted-foreground text-xs">
        {inPopover
          ? "Lookups to it wait until you accept."
          : "Review them in DaDict settings. Lookups to it wait until then."}
      </p>
    </div>
    {#if inPopover}
      {#each review.documents as document (document)}
        {@const text = change(document)}
        {@const href = link(document)}
        <section class="flex flex-col gap-0.5">
          <div class="flex items-baseline justify-between gap-3">
            <h3 class="text-muted-foreground text-xs font-medium">{documentName[document]}</h3>
            {#if href !== undefined}
              <!-- No referrer, so the server does not learn which page the word was looked up on. -->
              <a class="flex items-baseline text-xs" {href} target="_blank" rel="noreferrer"
                ><span class="underline underline-offset-2">Read</span><ArrowUpRight
                  class="ml-px size-2.5 shrink-0 self-start opacity-60"
                  aria-hidden="true"
                /></a
              >
            {/if}
          </div>
          {#if text !== undefined}
            <p class="text-xs leading-snug">{text}</p>
          {/if}
        </section>
      {/each}
      {#if summarized}
        <!-- The protocol has the client mark these as the server's own words. -->
        <p class="text-muted-foreground text-xs">Summaries written by {review.serverName}.</p>
      {/if}
      {#if failed}
        <p class="text-destructive text-xs">Could not accept them here. Review them in DaDict settings.</p>
      {/if}
    {/if}
  </div>
  <div class="flex justify-end gap-1.5 px-2.5 pt-1 pb-2">
    <button
      type="button"
      class="hover:bg-accent inline-flex h-7 cursor-pointer items-center rounded-md border px-2.5 text-xs font-medium"
      onclick={again}
    >
      Not now
    </button>
    {#if !inPopover || failed}
      <button
        type="button"
        class="bg-primary text-primary-foreground inline-flex h-7 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium hover:opacity-90"
        onclick={() => openServers(review.url)}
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
