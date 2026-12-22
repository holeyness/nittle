<script lang="ts">
  import type { CommentTag, DiffFile, DiffLine } from "$types";
  import { getAppState } from "$lib/state/context";
  import { addDraftKey } from "$lib/state/draftKeys";
  import type { SplitDisplayRow } from "$lib/diff/splitRows";
  import type { RowWindow } from "$lib/diff/rowWindow.svelte";
  import { markRange, type CharRange } from "$lib/diff/wordDiff";
  import { markHits } from "$lib/diff/search";
  import {
    inSavedRange, isPending, rawLine, newComment, selectedRange, suggestionFor, type Side,
  } from "$lib/diff/threads";
  import { startSelect } from "$lib/diff/selectDrag";
  import { cursorOnLine } from "$lib/state/cursorSteps";
  import { horizontalWheel } from "$lib/diff/horizontalWheel";
  import { lspAnchor } from "$lib/lsp/rowAnchor";
  import { PLAIN_ANNOTATIONS, hunkOfRowKey, type DiffAnnotations } from "$lib/diff/annotations";
  import type { MovedMark } from "$lib/diff/movedLines";
  import MovedMarker from "./MovedMarker.svelte";
  import CommentThread from "../comment/CommentThread.svelte";
  import CommentEditor from "../comment/CommentEditor.svelte";

  interface Props {
    file: DiffFile;
    win: RowWindow<SplitDisplayRow>;
    columns: number; // the longest line on this side
    side: Side;
    id: string;
    highlighted: (line: DiffLine, side?: Side) => string;
    annotations?: DiffAnnotations;
  }

  let { file, win, columns, side, id, highlighted, annotations = PLAIN_ANNOTATIONS }: Props = $props();
  const { ui, comments, cursor, search, prefs } = getAppState();
  const here = $derived(cursor.posFor(file.path));
  const fileComments = $derived(comments.comments.filter((comment) => comment.file === file.path));
  const hideFullFileHeader = $derived(prefs.fullFile && file.hunks.length === 1);

  function keyboardComment(event: MouseEvent, number: number): void {
    if (event.detail !== 0) return;
    if (event.shiftKey) {
      ui.extendAdd(file.path, side, number);
    } else {
      ui.startLineAdd(file.path, side, number);
    }
  }

  function renderCode(line: DiffLine, marks: Map<DiffLine, CharRange>): string {
    const html = highlighted(line, side);
    const mark = marks.get(line);
    const marked = mark ? markRange(html, mark.start, mark.end, `wd wd-${line.type}`) : html;
    // search offsets are indexed against line.content (new side); skip on old-pane lines whose
    // indentation differed so highlights never land on shifted characters.
    const hits = side === "old" && line.oldContent !== undefined ? undefined : search.hitsFor(file.path, line.oldLine, line.newLine);
    return markHits(marked, hits, search.active);
  }

  function movedAt(line: DiffLine | null | undefined): MovedMark | null {
    if (!line) return null;
    if (side === "new" && line.type === "addition" && line.newLine != null) return annotations.moved.mark("new", line.newLine);
    if (side === "old" && line.type === "deletion" && line.oldLine != null) return annotations.moved.mark("old", line.oldLine);
    return null;
  }

  async function saveComment(line: DiffLine, text: string, tag?: CommentTag): Promise<string | null> {
    const range = selectedRange(ui.adding, file.path, side);
    if (!range) return "The selected range is no longer available.";
    const comment = newComment({
      file: file.path,
      side,
      ...range,
      lineContent: rawLine(line, side),
      text,
      tag,
    });
    const error = await comments.add(comment);
    if (!error) ui.cancelAdd();
    return error;
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (scroll regions need keyboard access) -->
<section
  {id}
  class="split-pane split-pane-{side}"
  aria-label="{side === 'old' ? 'Old' : 'New'} version of {file.path}"
  tabindex="0"
  use:horizontalWheel
>
  <div class="split-label">{side === "old" ? "Old" : "New"}</div>
  <div class="split-rows" style="--columns:{columns}" data-rows>
  {#each win.rows as row (row.key)}
    {@const gap = win.gapBefore(row)}
    {#if gap}<div style="height:{gap}px" data-row-gap></div>{/if}
    {#if row.kind === "header"}
      {#if !hideFullFileHeader}
        <div class="split-hunk" title={row.text}>
          {row.text}{#if annotations.whitespaceHunks.has(hunkOfRowKey(row.key))}<span class="ws-label">whitespace only</span>{/if}
        </div>
      {/if}
    {:else if row.kind === "code"}
      {@const line = side === "old" ? row.pair.left : row.pair.right}
      {@const number = (side === "old" ? line?.oldLine : line?.newLine) ?? null}
      {@const moved = movedAt(line)}
      {@const onCursor = !!line && cursorOnLine(here, line, side)}
      {@const interactive = number != null && !annotations.readonly}
      {@const lsp = line && interactive ? lspAnchor(line, side) : null}
      {@const selected = number != null && isPending(ui.adding, ui.selecting, file.path, side, number)}
      {@const ranged = number != null && inSavedRange(fileComments, side, number)}
      <div
        class="diff-row split-line row-{line?.type ?? 'empty'}"
        class:row-moved={moved}
        class:cursor-row={onCursor}
        data-cursor={onCursor ? "" : undefined}
        aria-current={onCursor ? "location" : undefined}
        class:ws-only={annotations.whitespaceHunks.has(hunkOfRowKey(row.key))}
        class:range-selected={selected}
        class:in-range={ranged}
        style:min-height={prefs.wrap ? `${win.heightOf(row)}px` : undefined}
        data-oldline={side === "old" ? number ?? "" : ""}
        data-newline={side === "new" ? number ?? "" : ""}
      >
        <div class="split-gutter">
          <span class="bubble-gutter">
            {#if interactive}
              <button
                type="button"
                class="bubble-btn"
                aria-label="Comment on {side} line {number}"
                title="Comment — drag or shift-click to select a range"
                onmousedown={(event) => startSelect(event, ui, file.path, side, number)}
                onclick={(event) => keyboardComment(event, number)}
              ></button>
            {/if}
          </span>
          {#if interactive}
            <button
              type="button"
              class="lineno sel"
              aria-label="Select {side} line {number}"
              onmousedown={(event) => startSelect(event, ui, file.path, side, number)}
              onclick={(event) => keyboardComment(event, number)}
            >{number}</button>
          {:else}
            <span class="lineno">{number ?? ""}</span>
          {/if}
        </div>
        <div class="code code-{line?.type ?? 'empty'}">
          {#if moved?.first}<MovedMarker mark={moved} />{/if}<span class="code-inner" use:win.measure={prefs.wrap ? row.key : null} data-lsp-side={lsp?.side} data-lsp-line={lsp?.line}>{#if line}{@html renderCode(line, row.marks)}{/if}</span>
        </div>
      </div>
    {:else}
      {@const line = side === "old" ? row.pair.left : row.pair.right}
      {@const list = side === "old" ? row.oldComments : row.newComments}
      {@const adding = side === "old" ? row.oldAdding : row.newAdding}
      <div class="split-comment-slot" style="min-height:{win.heightOf(row)}px">
        {#if list.length || adding}
          <div class="comment-box" use:win.measure={row.key}>
            {#if list.length}
              <CommentThread comments={list} />
            {/if}
            {#if adding && line}
              <CommentEditor
                suggest={suggestionFor(file, ui.adding)}
                draftKey={ui.adding ? addDraftKey(ui.adding) : undefined}
                onSave={(text, tag) => saveComment(line, text, tag)}
                onCancel={() => ui.cancelAdd()}
              />
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  {/each}
  {#if win.tail}<div style="height:{win.tail}px" data-row-gap></div>{/if}
  </div>
</section>
