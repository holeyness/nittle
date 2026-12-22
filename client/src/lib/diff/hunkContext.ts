// decides, without loading a grammar, whether a file's hunks need the full text to be highlighted.
import type { DiffFile, DiffHunk } from "$types";

const PURE_DELETION = /\+(\d+),0\b/;
// seeding tokenizes every line before the deepest hunk; past this it isn't worth the fetch.
const MAX_CONTEXT_LINES = 4000;

// how many new-side lines come before the hunk.
export function linesBefore(hunk: DiffHunk): number {
  const first = hunk.lines.find((l) => l.newLine != null)?.newLine;
  if (first != null) return first - 1;
  return Number(PURE_DELETION.exec(hunk.header)?.[1] ?? 0);
}

// modified files whose hunks start mid-file need the full text to know their starting context.
export function needsFileText(file: DiffFile): boolean {
  if (file.changeType !== "modified" && file.changeType !== "renamed") return false;
  const deepest = Math.max(0, ...file.hunks.map(linesBefore));
  return deepest > 0 && deepest <= MAX_CONTEXT_LINES;
}
