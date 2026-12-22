<script lang="ts">
  import ChevronRight from "@lucide/svelte/icons/chevron-right"

  let { open }: { open: () => void } = $props()
</script>

<!-- Put after the last line's text, which only makes way for it on that line. It drops under a full one. -->
<span class="float-end ms-2">
  <button
    type="button"
    class="text-muted-foreground/70 hover:text-foreground focus-visible:text-foreground inline-flex cursor-pointer items-center gap-0.5 rounded-sm align-baseline text-xs"
    onclick={open}
  >
    Sources
    <ChevronRight class="size-3" aria-hidden="true" />
  </button>
</span>
