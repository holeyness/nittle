// what each keymap action does. thin: every handler calls a store method.

import type { AppState } from "$lib/state/context";
import { commitRange } from "$lib/diff/selectDrag";
import { FILE_LEVEL } from "$lib/state/cursorSteps";
import { createCommentActions } from "./commentActions";
import { createNavActions } from "./navActions";
import { pagePosition } from "./pageMove";
import { selectedSearchText } from "./selectionText";
import type { ActionId } from "./types";

export type ActionHandler = (count: number | null) => void;

export interface ActionEnv {
  app: AppState;
  currentPath: () => string | undefined; // the file the reader is in (scroll-aware in all-files view)
  halfPageRows: () => number;
}

export function createActions({ app, currentPath, halfPageRows }: ActionEnv): Partial<Record<ActionId, ActionHandler>> {
  const { ui, prefs, diff, comments, analysis, cursor, search, searchAll, lsp } = app;
  const n = (count: number | null): number => count ?? 1;
  return {
    ...createCommentActions(app),
    ...createNavActions(app, currentPath),
    "line.next": (c) => cursor.lines(currentPath(), n(c)),
    "line.prev": (c) => cursor.lines(currentPath(), -n(c)),
    "file.next": (c) => cursor.files(currentPath(), n(c)),
    "file.prev": (c) => cursor.files(currentPath(), -n(c)),
    "hunk.next": (c) => cursor.hunks(currentPath(), n(c)),
    "hunk.prev": (c) => cursor.hunks(currentPath(), -n(c)),
    "goto.top": () => cursor.top(currentPath()),
    "goto.bottom": (c) => (c === null ? cursor.bottom(currentPath()) : cursor.lineNumber(currentPath(), c)),
    "page.down": (c) => cursor.page(currentPath(), () => pagePosition(1, n(c)), halfPageRows() * n(c)),
    "page.up": (c) => cursor.page(currentPath(), () => pagePosition(-1, n(c)), -halfPageRows() * n(c)),
    "side.old": () => cursor.switchTo(currentPath(), "old"),
    "side.new": () => cursor.switchTo(currentPath(), "new"),
    // step through definition/viewer navigation history first, then fall back to cursor jump history
    "jump.back": () => {
      if (!lsp.navBack()) cursor.back(currentPath());
    },
    "jump.forward": () => {
      if (lsp.navForward()) return;
      lsp.cancelNavigation();
      lsp.closeViewer();
      cursor.forward(currentPath());
    },

    "search.file": () => {
      searchAll.close();
      lsp.references.close();
      search.start(currentPath(), selectedSearchText());
    },
    "search.all": () => {
      search.close();
      lsp.references.close();
      searchAll.start();
    },
    "search.next": (c) => search.next(n(c)),
    "search.prev": (c) => search.prev(n(c)),
    "comment.line": () => {
      const at = cursor.commentPos(currentPath());
      if (!at) return;
      if (at.line === FILE_LEVEL) ui.startFileAdd(at.path);
      else commitRange(ui, at.path, at.side, at.line, at.line);
    },
    "comment.file": () => {
      const at = cursor.commentPos(currentPath());
      if (at) ui.startFileAdd(at.path);
    },
    "visual.start": () => cursor.startVisual(currentPath()),
    "comment.range": () => {
      const range = cursor.visualRange;
      cursor.endVisual();
      if (range) commitRange(ui, range.path, range.side, range.from, range.to);
      else ui.clearSelect();
    },

    "review.viewed": () => {
      const path = currentPath();
      if (path) void comments.toggleViewed(path);
    },
    "review.preview": () => ui.openOverlay("compile"),
    "review.scorecard": () => {
      if (analysis.scorecard) ui.toggleOverlay("scorecard");
    },
    "view.order": () => prefs.setFileOrder(prefs.fileOrder === "review" ? "tree" : "review"),
    "view.tests": () => {
      if (analysis.scorecard) prefs.toggleHideTests();
    },
    "view.theme": () => prefs.toggleTheme(),
    "view.split": () => prefs.toggleSplit(),
    "view.wrap": () => prefs.toggleWrap(),
    "view.files": () => prefs.setFileView(prefs.fileView === "single" ? "all" : "single"),
    "view.refresh": () => void diff.refresh(),
    "code.definition": () => lsp.definitionAtCursor("definition"),
    "code.typeDefinition": () => lsp.definitionAtCursor("typeDefinition"),
    "code.hover": () => lsp.hoverAtCursor(),
    "code.references": () => lsp.referencesAtCursor(),
    "code.symbols": () => lsp.openDocumentSymbols(currentPath()),
    "code.workspaceSymbols": () => lsp.openWorkspaceSymbols(),
    "help.keys": () => ui.toggleOverlay("help"),
  };
}
