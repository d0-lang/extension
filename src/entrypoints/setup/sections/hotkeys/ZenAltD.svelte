<script lang="ts">
  import KeyboardIcon from "@lucide/svelte/icons/keyboard"
  import { Alert, AlertDescription, AlertTitle } from "$lib/components/ui/alert"
  import { isZen } from "./zen"
</script>

<!-- TODO: drop once Zen lets pages take Alt + D again. -->
{#await isZen() then zen}
  {#if zen}
    <Alert variant="warning">
      <KeyboardIcon />
      <AlertTitle>Zen keeps Alt + D for its address bar</AlertTitle>
      <AlertDescription>
        So Alt + D can't move to the next part of a word. To fix it, open Zen's Settings, go to Shortcuts,
        search for Alt + D, and set "When a website uses the same shortcut" to Prefer Website. Alt + D still
        opens the address bar on pages that don't use it.
      </AlertDescription>
    </Alert>
  {/if}
{/await}
