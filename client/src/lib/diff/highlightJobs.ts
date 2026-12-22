// what the highlight worker can do. results are plain arrays: line objects lose their identity
// on the way into a worker, so the page matches them up again by position.

import type { DiffFile } from "$types";
import { bundledLanguages } from "shiki/langs";
import { highlightFile } from "./highlight";
import { highlighterFor, highlightLines } from "./highlighter";
import { languageFor } from "./languages";

export type HighlightJob =
  | { kind: "diff"; file: DiffFile; text: string | null }
  | { kind: "text"; path: string; lines: string[] }
  | { kind: "fence"; label: string; lines: string[] }; // a markdown fence label ("ts", "csharp")

// one entry per diff line, hunks concatenated
export interface DiffHtml {
  html: (string | undefined)[];
  oldHtml: (string | undefined)[];
}

export interface HighlightResults {
  diff: DiffHtml;
  text: string[] | null; // null: no grammar
  fence: string[] | null;
}

async function highlightPlain(lang: string | null, lines: string[]): Promise<string[] | null> {
  const hl = lang ? await highlighterFor(lang) : null;
  return lang && hl ? highlightLines(hl, lines, lang).lines : null;
}

export async function runHighlightJob(job: HighlightJob): Promise<HighlightResults[HighlightJob["kind"]]> {
  if (job.kind === "text") return highlightPlain(languageFor(job.path), job.lines);
  if (job.kind === "fence") return highlightPlain(job.label in bundledLanguages ? job.label : languageFor(`x.${job.label}`), job.lines);
  const { html, oldHtml } = await highlightFile(job.file, job.text);
  const lines = job.file.hunks.flatMap((hunk) => hunk.lines);
  return { html: lines.map((l) => html.get(l)), oldHtml: lines.map((l) => oldHtml.get(l)) };
}
