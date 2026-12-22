<script lang="ts">
  import { untrack } from "svelte";
  import type { DiffFile } from "$types";
  import { getAppState } from "$lib/state/context";
  import { cursorOnLine } from "$lib/state/cursorSteps";
  import { createFileHighlight } from "$lib/diff/fileHighlight.svelte";
  import { splitRows, withSplitComments } from "$lib/diff/splitRows";
  import { createRowWindow } from "$lib/diff/rowWindow.svelte";
  import { widest } from "$lib/diff/columns";
  import { PLAIN_ANNOTATIONS, type DiffAnnotations } from "$lib/diff/annotations";
  import SplitPane from "./SplitPane.svelte";
  import SplitDivider from "./SplitDivider.svelte";

  let { file, annotations = PLAIN_ANNOTATIONS }: { file: DiffFile; annotations?: DiffAnnotations } = $props();
  const { comments, cursor, prefs, ui } = getAppState();
  const highlighted = createFileHighlight(() => file);
  const id = $props.id();
  let requestedRatio = $state(untrack(() => prefs.splitRatio));
  let effectiveRatio = $state(untrack(() => prefs.splitRatio));
  const codeRows = $derived(splitRows(file, prefs.ignoreWhitespace));
  const rows = $derived(annotations.readonly ? codeRows : withSplitComments(codeRows, file.path, comments.comments, ui.adding));
  const lines = $derived(file.hunks.flatMap((hunk) => hunk.lines));
  const oldColumns = $derived(widest(lines.filter((l) => l.oldLine != null).map((l) => l.oldContent ?? l.content)));
  const newColumns = $derived(widest(lines.filter((l) => l.newLine != null).map((l) => l.content)));
  const here = $derived(cursor.posFor(file.path));
  const win = createRowWindow({
    rows: () => rows,
    wrap: () => prefs.wrap,
    hideHeaders: () => prefs.fullFile && file.hunks.length === 1,
    hasCursor: (row) =>
      row.kind === "code" &&
      ((!!row.pair.left && cursorOnLine(here, row.pair.left, "old")) || (!!row.pair.right && cursorOnLine(here, row.pair.right, "new"))),
    isLine: (row, side, line) => row.kind === "code" && (side === "old" ? row.pair.left?.oldLine : row.pair.right?.newLine) === line,
  });
  $effect(() => {
    void codeRows;
    untrack(win.forgetUnmounted);
  });
  $effect(() => {
    requestedRatio = prefs.splitRatio;
  });
</script>

<div class="split-diff" style="--split-ratio:{effectiveRatio}" use:win.attach={file.path}>
  <SplitPane {file} {win} columns={oldColumns} side="old" id="{id}-old" {highlighted} {annotations} />
  <SplitDivider
    value={requestedRatio}
    controls="{id}-old"
    onResize={(value) => (requestedRatio = value)}
    onEffectiveResize={(value) => (effectiveRatio = value)}
    onCommit={() => prefs.setSplitRatio(requestedRatio)}
  />
  <SplitPane {file} {win} columns={newColumns} side="new" id="{id}-new" {highlighted} {annotations} />
</div>
