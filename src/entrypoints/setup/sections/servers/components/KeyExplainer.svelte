<script lang="ts">
  import KeyRoundIcon from "@lucide/svelte/icons/key-round"
  import ShieldAlertIcon from "@lucide/svelte/icons/shield-alert"
  import ShieldCheckIcon from "@lucide/svelte/icons/shield-check"
  import SignatureIcon from "@lucide/svelte/icons/signature"
  import { Button } from "$lib/components/ui/button"
  import { DialogFooter, DialogHeader, DialogTitle } from "$lib/components/ui/dialog"

  let { keyChanged = false, onBack }: { keyChanged?: boolean; onBack: () => void } = $props()

  const points = [
    { icon: KeyRoundIcon, bold: "The server has a secret key", rest: "that nobody else has." },
    { icon: SignatureIcon, bold: "It signs everything it sends", rest: "with that key." },
    {
      icon: ShieldCheckIcon,
      bold: "DaDict learns its signature",
      rest: "when you add it, and checks it every time.",
    },
    { icon: ShieldAlertIcon, bold: "A wrong signature?", rest: "DaDict pauses the server and asks you." },
  ]

  let title = $state<HTMLElement | null>(null)
  // A keyboard user lands on the new view, not on the body.
  $effect(() => {
    title?.focus()
  })
</script>

<DialogHeader>
  <DialogTitle bind:ref={title} tabindex={-1} class="pr-6 leading-snug outline-none"
    >How DaDict recognizes a server</DialogTitle
  >
</DialogHeader>

<ul class="flex flex-col gap-3">
  {#each points as point (point.bold)}
    <li class="flex items-center gap-3">
      <span class="bg-link/10 text-link grid size-8 shrink-0 place-items-center rounded-full">
        <point.icon class="size-4" />
      </span>
      <p><span class="font-medium">{point.bold}</span> {point.rest}</p>
    </li>
  {/each}
</ul>

{#if keyChanged}
  <div class="flex flex-col gap-2 border-t pt-3">
    <p class="font-medium">Why would the key change?</p>
    <p>
      <span class="text-success font-medium">Usually:</span> the people who run the server made a new one.
    </p>
    <p>
      <span class="text-destructive font-medium">Sometimes:</span> someone else took over its address and pretends
      to be it.
    </p>
    <p class="text-muted-foreground">
      A post about the new key on the server's news page tells the two apart.
    </p>
  </div>
{:else}
  <p class="text-muted-foreground">
    It can't tell you who runs the server, only that it's still the one you added.
  </p>
{/if}

<DialogFooter class="py-2">
  <Button variant="outline" onclick={onBack}>Back</Button>
</DialogFooter>
