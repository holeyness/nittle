<script lang="ts">
  import type { MovedMark } from "$lib/diff/movedLines";
  import { getAppState } from "$lib/state/context";
  import { showIfHidden } from "$lib/state/showIfHidden";

  let { mark }: { mark: MovedMark } = $props();
  const { ui, diff, prefs } = getAppState();

  function goToMoved(): void {
    showIfHidden({ diff, prefs }, { path: mark.file, side: "new" });
    ui.selectFile(mark.file);
  }
</script>

<span class="moved-anchor">
  <button type="button" class="moved-label" title="Go to {mark.file}" onclick={goToMoved}>{mark.label}</button>
</span>
