<script lang="ts">
  import Deck from "$lib/components/Deck.svelte"
  import Keycap from "$lib/components/Keycap.svelte"
</script>

<div class="mx-auto flex max-w-md flex-col items-center gap-2 py-16 text-center">
  <Deck class="text-muted-foreground mb-2 size-16" />
  <h1 class="text-xl font-semibold">No kept words</h1>
  <p class="text-muted-foreground text-sm">
    Press <Keycap>Q</Keycap> in the popover, or its card button, to keep a word with its sentence. It waits here
    until you pick its meanings and send it to Anki.
  </p>
</div>
