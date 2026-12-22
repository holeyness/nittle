<script lang="ts">
  import { untrack } from "svelte";
  import type { DiffFile, DiffLine, CommentTag } from "$types";
  import { getAppState } from "$lib/state/context";
  import { addDraftKey } from "$lib/state/draftKeys";
  import { createFileHighlight } from "$lib/diff/fileHighlight.svelte";
  import { markRange, type CharRange } from "$lib/diff/wordDiff";
  import { markHits } from "$lib/diff/search";
  import { inSavedRange, isPending, rawLine, newComment, selectedRange, suggestionFor, type Side } from "$lib/diff/threads";
  import { anchorOf, unifiedRows, withUnifiedComments } from "$lib/diff/unifiedRows";
  import { createRowWindow } from "$lib/diff/rowWindow.svelte";
  import { widest } from "$lib/diff/columns";
  import { startSelect } from "$lib/diff/selectDrag";
  import { cursorOnLine } from "$lib/state/cursorSteps";
  import { PLAIN_ANNOTATIONS, type DiffAnnotations } from "$lib/diff/annotations";
  import type { MovedMark } from "$lib/diff/movedLines";
  import MovedMarker from "./MovedMarker.svelte";
  import CommentThread from "../comment/CommentThread.svelte";
  import CommentEditor from "../comment/CommentEditor.svelte";

  let { file, annotations = PLAIN_ANNOTATIONS }: { file: DiffFile; annotations?: DiffAnnotations } = $props();
  const { ui, comments, cursor, search, prefs } = getAppState();
  const here = $derived(cursor.posFor(file.path));
  const highlighted = createFileHighlight(() => file);
  const hideFullFileHeader = $derived(prefs.fullFile && file.hunks.length === 1);

  const SIGN: Record<DiffLine["type"], string> = { addition: "+", deletion: "−", context: " " };
  const fileComments = $derived(comments.comments.filter((c) => c.file === file.path));

  const codeRows = $derived(unifiedRows(file, prefs.ignoreWhitespace));
  const rows = $derived(annotations.readonly ? codeRows : withUnifiedComments(codeRows, file.path, comments.comments, ui.adding));
  const lines = $derived(file.hunks.flatMap((hunk) => hunk.lines));
  const columns = $derived(widest(lines.map((l) => l.content)));
  const digits = $derived(String(lines.reduce((max, l) => Math.max(max, l.oldLine ?? 0, l.newLine ?? 0), 0)).length);
  const win = createRowWindow({
    rows: () => rows,
    wrap: () => prefs.wrap,
    hideHeaders: () => hideFullFileHeader,
    hasCursor: (row) => row.kind === "code" && cursorOnLine(here, row.line),
    isLine: (row, side, line) => row.kind === "code" && (side === "old" ? row.line.oldLine : row.line.newLine) === line,
  });
  $effect(() => {
    void codeRows;
    untrack(win.forgetUnmounted);
  });

  function render(line: DiffLine, marks: Map<DiffLine, CharRange>): string {
    const html = highlighted(line);
    const mark = marks.get(line);
    const marked = mark ? markRange(html, mark.start, mark.end, `wd wd-${line.type}`) : html;
    return markHits(marked, search.hitsFor(file.path, line.oldLine, line.newLine), search.active);
  }

  function movedAt(line: DiffLine): MovedMark | null {
    if (line.type === "addition" && line.newLine != null) return annotations.moved.mark("new", line.newLine);
    if (line.type === "deletion" && line.oldLine != null) return annotations.moved.mark("old", line.oldLine);
    return null;
  }

  async function saveAdd(side: Side, line: DiffLine, text: string, tag?: CommentTag): Promise<string | null> {
    const range = selectedRange(ui.adding, file.path, side);
    if (!range) return "The selected range is no longer available.";
    const error = await comments.add(newComment({ file: file.path, side, ...range, lineContent: rawLine(line), text, tag }));
    if (!error) ui.cancelAdd();
    return error;
  }
</script>

<table class="diff-table" style="--columns:{columns};--digits:{digits}" use:win.attach={file.path}>
  <tbody>
    {#each win.rows as row (row.key)}
      {@const whitespaceOnly = annotations.whitespaceHunks.has(row.hunk)}
      {@const gap = win.gapBefore(row)}
      {#if gap}<tr style="height:{gap}px" data-row-gap><td colspan="4"></td></tr>{/if}
      {#if row.kind === "header"}
        {#if !hideFullFileHeader}
          <tr class="hunk-header"><td colspan="4">{row.text}{#if whitespaceOnly}<span class="ws-label">whitespace only</span>{/if}</td></tr>
        {/if}
      {:else if row.kind === "code"}
        {@const line = row.line}
        {@const a = annotations.readonly ? null : anchorOf(line)}
        {@const moved = movedAt(line)}
        {@const onCursor = cursorOnLine(here, line)}
        {@const selected = a ? isPending(ui.adding, ui.selecting, file.path, a.side, a.line) : false}
        {@const ranged = a ? inSavedRange(fileComments, a.side, a.line) : false}
        <tr
          class="diff-row row-{line.type}{moved ? ' row-moved' : ''}{onCursor ? ' cursor-row' : ''}{selected ? ' range-selected' : ''}{ranged ? ' in-range' : ''}{whitespaceOnly ? ' ws-only' : ''}"
          data-cursor={onCursor ? "" : undefined}
          aria-current={onCursor ? "location" : undefined}
          data-oldline={line.oldLine ?? ""}
          data-newline={line.newLine ?? ""}
        >
          <td class="bubble-gutter">
            {#if a}
              <button
                type="button"
                class="bubble-btn"
                title="Comment — drag or shift-click to select a range"
                aria-label="Comment on line {a.line}"
                onmousedown={(e) => startSelect(e, ui, file.path, a.side, a.line)}
              ></button>
            {/if}
          </td>
          <td class="lineno" class:sel={a} onmousedown={a ? (e) => startSelect(e, ui, file.path, a.side, a.line) : undefined}>{line.oldLine ?? ""}</td>
          <td class="lineno" class:sel={a} onmousedown={a ? (e) => startSelect(e, ui, file.path, a.side, a.line) : undefined}>{line.newLine ?? ""}</td>
          <td class="code" use:win.measure={prefs.wrap ? row.key : null}>{#if moved?.first}<MovedMarker mark={moved} />{/if}<span class="sign">{SIGN[line.type]}</span><span class="code-inner" data-lsp-side={a?.side} data-lsp-line={a?.line}>{@html render(line, row.marks)}</span></td>
        </tr>
      {:else}
        <tr class="comment-row">
          <td class="comment-cell" colspan="4">
            <div class="comment-box" use:win.measure={row.key}>
              {#if row.comments.length > 0}<CommentThread comments={row.comments} />{/if}
              {#if row.adding}
                <CommentEditor suggest={suggestionFor(file, ui.adding)} draftKey={ui.adding ? addDraftKey(ui.adding) : undefined} onSave={(text, tag) => saveAdd(row.anchor.side, row.line, text, tag)} onCancel={() => ui.cancelAdd()} />
              {/if}
            </div>
          </td>
        </tr>
      {/if}
    {/each}
    {#if win.tail}<tr style="height:{win.tail}px" data-row-gap><td colspan="4"></td></tr>{/if}
  </tbody>
</table>
