// text widths in monospace columns, so horizontal scroll ranges do not depend on which rows are mounted.

const TAB_SIZE = 8;

export function columnsOf(text: string): number {
  if (!text.includes("\t")) return text.length;
  let columns = 0;
  for (const ch of text) columns += ch === "\t" ? TAB_SIZE - (columns % TAB_SIZE) : 1;
  return columns;
}

export function widest(texts: Iterable<string>): number {
  let max = 0;
  for (const text of texts) max = Math.max(max, columnsOf(text));
  return max;
}
