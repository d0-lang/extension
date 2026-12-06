<script lang="ts">
  import Keycap from "$lib/components/Keycap.svelte"

  /** How to let pages take Alt + D in Zen, which keeps it for its address bar. */
</script>

<p class="text-muted-foreground text-sm">
  Zen keeps <Keycap>Alt</Keycap> + <Keycap>D</Keycap> for its address bar, so <Keycap>D</Keycap> can't move to the
  next part of a word. One setting in Zen fixes it:
</p>
<ol class="text-muted-foreground list-decimal space-y-1 pl-5 text-sm">
  <li>
    Open Zen's <span class="text-foreground">Settings</span>, then
    <span class="text-foreground">Shortcuts</span>.
  </li>
  <li>Search for <Keycap>Alt</Keycap> + <Keycap>D</Keycap>.</li>
  <li>
    Set <span class="text-foreground">When a website uses the same shortcut</span> to
    <span class="text-foreground">Prefer Website</span>.
  </li>
</ol>
<p class="text-muted-foreground text-sm">
  <Keycap>Alt</Keycap> + <Keycap>D</Keycap> still opens the address bar on pages that don't use it.
</p>
