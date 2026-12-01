<script lang="ts">
  import KeyRoundIcon from "@lucide/svelte/icons/key-round"
  import ShieldAlertIcon from "@lucide/svelte/icons/shield-alert"
  import ShieldCheckIcon from "@lucide/svelte/icons/shield-check"
  import { Button } from "$lib/components/ui/button"
  import { DialogFooter, DialogHeader, DialogTitle } from "$lib/components/ui/dialog"

  let { onBack }: { onBack: () => void } = $props()

  const points = [
    {
      icon: KeyRoundIcon,
      title: "The server has a secret key.",
      text: "Only it holds this key, and it signs everything it sends with it.",
    },
    {
      icon: ShieldCheckIcon,
      title: "DaDict keeps the server's public key.",
      text: "It saves it when you add the server, and checks every update's signature with it.",
    },
    {
      icon: ShieldAlertIcon,
      title: "Another server can't sign the same way.",
      text: "If one ever answers at this address, lookups pause and you're asked what to do.",
    },
  ]

  let title = $state<HTMLElement | null>(null)
  // A keyboard user lands on the new view, not on the body.
  $effect(() => {
    title?.focus()
  })
</script>

<DialogHeader>
  <DialogTitle bind:ref={title} tabindex={-1} class="pr-6 leading-snug outline-none"
    >How DaDict knows it's the same server</DialogTitle
  >
</DialogHeader>

<ul class="flex flex-col gap-3">
  {#each points as point (point.title)}
    <li class="flex gap-3">
      <span class="bg-link/10 text-link grid size-8 shrink-0 place-items-center rounded-full">
        <point.icon class="size-4" />
      </span>
      <p>
        <span class="font-medium">{point.title}</span>
        <span class="text-muted-foreground">{point.text}</span>
      </p>
    </li>
  {/each}
</ul>
<p class="text-muted-foreground">
  This doesn't say who runs the server. It only makes sure it stays the one you added.
</p>

<DialogFooter class="py-2">
  <Button variant="outline" onclick={onBack}>Back</Button>
</DialogFooter>
