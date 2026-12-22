import type { Comment, DiffFile, DiffLine } from "$types";
import type { IgnoreWhitespace } from "./whitespace";
import { lineComments, isAddingAt, type AddTarget, type Side } from "./threads";
import { hunkMarks, type CharRange } from "./wordDiff";

export interface LineAnchor {
  side: Side;
  line: number;
}
type HeaderRow = { key: string; kind: "header"; hunk: number; text: string };
type CodeRow = { key: string; kind: "code"; hunk: number; line: DiffLine; marks: Map<DiffLine, CharRange> };
type CommentRow = { key: string; kind: "comment"; hunk: number; line: DiffLine; anchor: LineAnchor; comments: Comment[]; adding: boolean };
export type UnifiedRow = HeaderRow | CodeRow | CommentRow;

// additions + context anchor on the new side; deletions (and old-only ignored lines) anchor on old.
export function anchorOf(line: DiffLine): LineAnchor | null {
  if (line.newLine != null) return { side: "new", line: line.newLine };
  if (line.oldLine != null) return { side: "old", line: line.oldLine };
  return null;
}

export function unifiedRows(file: DiffFile, ignoreWhitespace: IgnoreWhitespace = "none"): UnifiedRow[] {
  return file.hunks.flatMap((hunk, hi): UnifiedRow[] => {
    const marks = hunkMarks(hunk.lines, ignoreWhitespace);
    const code = hunk.lines.map((line, li): UnifiedRow => ({ key: `${hi}-${li}`, kind: "code", hunk: hi, line, marks }));
    return hunk.header ? [{ key: `${hi}-header`, kind: "header", hunk: hi, text: hunk.header }, ...code] : code;
  });
}

// code rows keep their identity, so a comment change re-renders only comment rows.
export function withUnifiedComments(rows: UnifiedRow[], path: string, comments: Comment[], adding: AddTarget | null): UnifiedRow[] {
  const at = lineComments(comments, path);
  const addingHere = adding?.file === path && adding.line != null;
  if (at.size === 0 && !addingHere) return rows;
  return rows.flatMap((row): UnifiedRow[] => {
    const anchor = row.kind === "code" ? anchorOf(row.line) : null;
    if (row.kind !== "code" || !anchor) return [row];
    const list = at.get(`${anchor.side}:${anchor.line}`) ?? [];
    const here = isAddingAt(adding, path, anchor.side, anchor.line);
    if (!list.length && !here) return [row];
    return [row, { key: `${row.key}-comment`, kind: "comment", hunk: row.hunk, line: row.line, anchor, comments: list, adding: here }];
  });
}
