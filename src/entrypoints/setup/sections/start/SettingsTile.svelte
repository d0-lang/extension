<script lang="ts">
  import type { Component, Snippet } from "svelte"
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right"

  /** A link to a settings section, under a small drawing of what it changes. */
  let {
    href,
    label,
    icon: Icon,
    children,
  }: { href: string; label: string; icon: Component<{ class?: string }>; children: Snippet } = $props()
</script>

<a
  {href}
  class="group bg-background hover:bg-accent/60 focus-visible:ring-ring flex flex-col overflow-hidden rounded-lg border outline-none focus-visible:ring-2"
>
  <div
    class="bg-muted relative flex h-24 items-center justify-center overflow-hidden border-b"
    aria-hidden="true"
  >
    {@render children()}
  </div>
  <span class="flex items-center gap-2 px-3 py-2 text-sm font-medium">
    <Icon class="text-muted-foreground size-4" />
    {label}
    <ChevronRightIcon
      class="text-muted-foreground ml-auto size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
    />
  </span>
</a>
