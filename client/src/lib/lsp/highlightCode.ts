// syntax highlighting for code that is not a diff row: fenced blocks in hover docs and the
// read-only file viewer. both use the diff's shiki theme, so the colors follow the viewer's
// light and dark tokens.

import { highlight } from "$lib/diff/highlightClient";

// the viewer highlights at most this many lines (tokenizing is ~0.1ms per line)
export const MAX_HIGHLIGHT_LINES = 6000;

// one html string per line, or null when there is no grammar for the path
export async function highlightText(path: string, text: string): Promise<string[] | null> {
  const lines = text.split(/\r?\n/);
  return lines.length > MAX_HIGHLIGHT_LINES ? null : highlight({ kind: "text", path, lines });
}

// highlight every fenced code block under `container` in place. the markdown was sanitized before
// it got here and shiki output only contains escaped text and color styles.
export async function highlightCodeBlocks(container: HTMLElement): Promise<void> {
  const blocks = [...container.querySelectorAll<HTMLElement>("pre > code[class*='language-']")];
  for (const block of blocks) {
    const label = /language-([\w+#.-]+)/.exec(block.className)?.[1];
    if (!label) continue;
    const html = await highlight({ kind: "fence", label, lines: (block.textContent ?? "").replace(/\n$/, "").split("\n") });
    if (html && block.isConnected) block.innerHTML = html.join("\n");
  }
}
