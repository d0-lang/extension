<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"
  import { Button } from "$lib/components/ui/button"
  import type { AiSort } from "./sort.svelte"

  /** The end, with words still on the list. With none, the page plays the finale instead. */
  let { sort }: { sort: AiSort } = $props()

  const sent = $derived(sort.sent)
</script>

<div class="mx-auto flex w-full max-w-md flex-col gap-5 pt-[clamp(1.5rem,9vh,6rem)] text-center">
  <h1 class="text-3xl font-semibold tracking-tight">
    {sent === 0 ? "No cards sent" : `${sent} ${sent === 1 ? "card is" : "cards are"} in Anki`}
  </h1>
  <Button size="lg" class="h-11 text-base" onclick={sort.close}>
    Back to kept words
    <Keycap class="border-primary-foreground/40 text-primary-foreground ms-1 touch:hidden">Enter</Keycap>
  </Button>
</div>
