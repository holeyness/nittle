// text widths in monospace columns, so horizontal scroll ranges do not depend on which rows are mounted.

const TAB_SIZE = 8;
const PLAIN = /^[ -~]*$/;

// characters outside ascii count as two: some are that wide, and too much room is harmless.
export function columnsOf(text: string): number {
  if (PLAIN.test(text)) return text.length;
  let columns = 0;
  for (const ch of text) columns += ch === "\t" ? TAB_SIZE - (columns % TAB_SIZE) : PLAIN.test(ch) ? 1 : 2;
  return columns;
}

export function widest(texts: Iterable<string>): number {
  let max = 0;
  for (const text of texts) max = Math.max(max, columnsOf(text));
  return max;
}
