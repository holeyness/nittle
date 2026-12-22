import type { Comment, DiffFile, DiffLine } from "$types";
import type { IgnoreWhitespace } from "./whitespace";
import { lineComments, isAddingAt, type AddTarget } from "./threads";
import { pairLines, hunkMarks, type CharRange, type SplitRow } from "./wordDiff";

type HeaderRow = { key: string; kind: "header"; text: string };
type CodeRow = { key: string; kind: "code"; pair: SplitRow; marks: Map<DiffLine, CharRange> };
type CommentRow = {
  key: string;
  kind: "comment";
  pair: SplitRow;
  oldComments: Comment[];
  newComments: Comment[];
  oldAdding: boolean;
  newAdding: boolean;
};
export type SplitDisplayRow = HeaderRow | CodeRow | CommentRow;

export function splitRows(file: DiffFile, ignoreWhitespace: IgnoreWhitespace = "none"): SplitDisplayRow[] {
  const result: SplitDisplayRow[] = [];
  file.hunks.forEach((hunk, hunkIndex) => {
    if (hunk.header) {
      result.push({ key: `${hunkIndex}-header`, kind: "header", text: hunk.header });
    }
    const marks = hunkMarks(hunk.lines, ignoreWhitespace);
    pairLines(hunk.lines).forEach((pair, rowIndex) => {
      result.push({ key: `${hunkIndex}-${rowIndex}`, kind: "code", pair, marks });
    });
  });
  return result;
}

// both panes render the same row slots, including a shared slot for comments on either side.
// code rows keep their identity, so a comment change re-renders only comment rows.
export function withSplitComments(rows: SplitDisplayRow[], path: string, comments: Comment[], adding: AddTarget | null): SplitDisplayRow[] {
  const at = lineComments(comments, path);
  const addingHere = adding?.file === path && adding.line != null;
  if (at.size === 0 && !addingHere) return rows;
  return rows.flatMap((row): SplitDisplayRow[] => {
    if (row.kind !== "code") return [row];
    const oldLine = row.pair.left?.oldLine ?? null;
    const newLine = row.pair.right?.newLine ?? null;
    const oldComments = at.get(`old:${oldLine}`) ?? [];
    const newComments = at.get(`new:${newLine}`) ?? [];
    const oldAdding = oldLine != null && isAddingAt(adding, path, "old", oldLine);
    const newAdding = newLine != null && isAddingAt(adding, path, "new", newLine);
    if (!oldComments.length && !newComments.length && !oldAdding && !newAdding) return [row];
    return [row, { key: `${row.key}-comment`, kind: "comment", pair: row.pair, oldComments, newComments, oldAdding, newAdding }];
  });
}
