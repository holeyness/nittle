// mounts only the rows near the viewport. every position comes from the row list, so opening a
// file, dragging a selection or adding a comment costs the same in a 50-line and a 10,000-line file.

import { flushSync, untrack } from "svelte";
import type { Action } from "svelte/action";
import type { Side } from "./threads";
import { ROW_HEIGHT } from "./metrics";

const OVERSCAN_PX = 800;
const STEP = 10; // the window moves in steps of this many rows, so small scrolls change nothing
export const HEADER_HEIGHT = 30;
export const COMMENT_PADDING = 12; // vertical padding around a comment box, in both layouts

export interface WindowRow {
  key: string;
  kind: "header" | "code" | "comment";
}

interface RowWindowOptions<T extends WindowRow> {
  rows: () => T[];
  wrap: () => boolean;
  hideHeaders: () => boolean;
  hasCursor: (row: T) => boolean;
  isLine: (row: T, side: Side, line: number) => boolean;
}

interface Registered {
  topOf: (side: Side, line: number) => number | null;
  sync: () => void;
}

const windows = new Map<string, Registered>();

// where a line sits inside the scrolled diff pane, mounted or not
export function lineTop(path: string, side: Side, line: number): number | null {
  return windows.get(path)?.topOf(side, line) ?? null;
}

// a scroll set from code only reports itself on the next frame; without this the rows it lands
// on would be blank for one paint.
export function syncRowWindows(): void {
  for (const entry of windows.values()) entry.sync();
}

function selectingText(node: Node): boolean {
  const selection = document.getSelection();
  return !!selection && !selection.isCollapsed && node.contains(selection.anchorNode);
}

export function createRowWindow<T extends WindowRow>(options: RowWindowOptions<T>) {
  let node: HTMLElement | null = null;
  let origin: HTMLElement | null = null; // its top edge is where row 0 starts
  let pane: HTMLElement | null = null;
  let view = $state.raw({ top: 0, bottom: 0 });
  let held = $state.raw<[number, number] | null>(null);
  let measured = $state.raw<ReadonlyMap<string, number>>(new Map());
  const elements = new Map<string, Set<HTMLElement>>();
  const keyOf = new WeakMap<Element, string>();

  function heightOf(row: T, sizes: ReadonlyMap<string, number>, wrap: boolean, hideHeaders: boolean): number {
    if (row.kind === "header") return hideHeaders ? 0 : HEADER_HEIGHT;
    if (row.kind === "comment") return (sizes.get(row.key) ?? 0) + COMMENT_PADDING;
    return wrap ? Math.max(ROW_HEIGHT, sizes.get(row.key) ?? 0) : ROW_HEIGHT;
  }

  // offsets[i] is the top of row i; the last entry is the total height
  const offsets = $derived.by(() => {
    const list = options.rows();
    const wrap = options.wrap();
    const hideHeaders = options.hideHeaders();
    const out = new Float64Array(list.length + 1);
    for (let i = 0; i < list.length; i++) out[i + 1] = out[i]! + heightOf(list[i]!, measured, wrap, hideHeaders);
    return out;
  });

  function indexAt(y: number): number {
    let lo = 0;
    let hi = offsets.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid + 1]! <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  const first = $derived(Math.floor(indexAt(view.top - OVERSCAN_PX) / STEP) * STEP);
  const last = $derived(Math.min(options.rows().length, Math.ceil((indexAt(view.bottom + OVERSCAN_PX) + 1) / STEP) * STEP));
  const start = $derived(held ? Math.min(held[0], first) : first);
  const end = $derived(held ? Math.min(options.rows().length, Math.max(held[1], last)) : last);

  // comment rows hold editors and their state, and keyboard navigation looks the cursor row up in
  // the dom, so both stay mounted wherever the viewport is.
  const pinned = $derived.by(() => {
    const out: number[] = [];
    options.rows().forEach((row, i) => {
      if (row.kind === "comment" || options.hasCursor(row)) out.push(i);
    });
    return out;
  });

  const layout = $derived.by(() => {
    const list = options.rows();
    const rows: T[] = [];
    const gaps = new Map<string, number>();
    let bottom = 0;
    const push = (i: number): void => {
      const gap = offsets[i]! - bottom;
      if (gap > 0) gaps.set(list[i]!.key, gap);
      rows.push(list[i]!);
      bottom = offsets[i + 1]!;
    };
    for (const i of pinned) if (i < start) push(i);
    for (let i = start; i < end; i++) push(i);
    for (const i of pinned) if (i >= end) push(i);
    return { rows, gaps, tail: offsets[offsets.length - 1]! - bottom };
  });

  function read(): void {
    if (!node || !origin || !pane) return;
    // dropping rows out of a live text selection would drop them from what gets copied
    held = selectingText(node) ? [start, end] : null;
    const top = pane.getBoundingClientRect().top - origin.getBoundingClientRect().top;
    view = { top, bottom: top + pane.clientHeight };
  }

  // heights of unmounted rows are kept even when the text or width changed: an old height is a
  // better guess than one line, and a row is measured again whenever it mounts.
  function remeasure(targets: Iterable<Element>): void {
    const next = new Map(measured);
    let wrapped = false;
    for (const target of targets) {
      const key = keyOf.get(target);
      const group = key === undefined ? undefined : elements.get(key);
      if (key === undefined || !group) continue;
      next.set(key, Math.max(...[...group].map((el) => el.offsetHeight)));
      wrapped ||= !target.classList.contains("comment-box");
    }
    if ([...next].every(([key, height]) => measured.get(key) === height)) return;
    // hold the reader's place. a comment grows downward from its line, so the top row stays put; code
    // rows are first measured after a jump, which lands its target in the middle.
    const inside = view.top > 0 && view.top < offsets[offsets.length - 1]!;
    const anchor = indexAt(wrapped ? (view.top + view.bottom) / 2 : view.top);
    const before = offsets[anchor]!;
    measured = next;
    flushSync();
    const shift = offsets[anchor]! - before;
    if (inside && shift !== 0 && pane) {
      pane.scrollTop += shift;
      read();
      flushSync();
    }
  }

  // a resize observer runs after layout and before paint, so both sides change height in one frame
  const sizes = new ResizeObserver((entries) => remeasure(entries.map((entry) => entry.target)));

  const attach: Action<HTMLElement, string> = (el, path) => {
    node = el;
    const top = (origin = el.querySelector<HTMLElement>("[data-rows]") ?? el);
    pane = el.closest<HTMLElement>("[data-diff-pane]");
    if (!pane) return;
    const scroller = pane;
    const resized = new ResizeObserver(read);
    resized.observe(scroller);
    // a file above this one collapsing moves these rows without a scroll or a resize of their own
    const files = el.closest("[data-file-sections]");
    if (files) resized.observe(files);
    scroller.addEventListener("scroll", read, { passive: true });
    const entry: Registered = {
      topOf(side, line) {
        const i = options.rows().findIndex((row) => options.isLine(row, side, line));
        if (i < 0) return null;
        return top.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop + offsets[i]!;
      },
      sync() {
        read();
        flushSync();
      },
    };
    windows.set(path, entry);
    untrack(read);
    return {
      destroy() {
        if (windows.get(path) === entry) windows.delete(path);
        scroller.removeEventListener("scroll", read);
        resized.disconnect();
        sizes.disconnect();
      },
    };
  };

  // reports an element's natural height for its row; null while the row's height is fixed
  const measure: Action<HTMLElement, string | null> = (el, initial) => {
    let key: string | null = null;
    function set(next: string | null): void {
      if (next === key) return;
      if (key !== null) {
        sizes.unobserve(el);
        const group = elements.get(key);
        group?.delete(el);
        if (group?.size === 0) elements.delete(key);
        // the row may have been as tall as the side that just left
        for (const rest of group ?? []) {
          sizes.unobserve(rest);
          sizes.observe(rest);
        }
      }
      key = next;
      if (next === null) return;
      keyOf.set(el, next);
      const group = elements.get(next) ?? new Set();
      elements.set(next, group.add(el));
      sizes.observe(el);
    }
    set(initial);
    return { update: set, destroy: () => set(null) };
  };

  return {
    get rows(): T[] {
      return layout.rows;
    },
    gapBefore: (row: T): number => layout.gaps.get(row.key) ?? 0,
    get tail(): number {
      return layout.tail;
    },
    // both panes give a row the taller side's height
    heightOf: (row: T): number => heightOf(row, measured, options.wrap(), options.hideHeaders()),
    attach,
    measure,
  };
}

export type RowWindow<T extends WindowRow> = ReturnType<typeof createRowWindow<T>>;
