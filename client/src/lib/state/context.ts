import { getContext, setContext } from "svelte";
import type { DiffResult, SearchHit } from "$types";
import { createPrefsStore, type PrefsStore } from "./prefs.svelte";
import { createUiStore, type UiStore } from "./ui.svelte";
import { createDiffStore, type DiffStore } from "./diff.svelte";
import { createHistoryStore, getHistory, type HistoryStore } from "./history.svelte";
import { getDiff, switchTarget } from "$lib/api/diff";
import { createReviewStore, type ReviewStore } from "./review.svelte";
import { createCommentsStore, type CommentsStore } from "./comments.svelte";
import { createDraftsStore, type DraftsStore } from "./drafts.svelte";
import { addDraftKey } from "./draftKeys";
import { createAnalysisStore, type AnalysisStore } from "./analysis.svelte";
import { createCursorStore, type CursorStore } from "./cursor.svelte";
import { createCommentFocus, type CommentFocus } from "./commentFocus.svelte";
import { visibleCursor } from "./commentsAtCursor";
import { showIfHidden } from "./showIfHidden";
import { createFilePicker, type FilePicker } from "./filePicker.svelte";
import { createSearchAllStore, type SearchAllStore } from "./searchAll.svelte";
import { createSearchStore, type SearchStore } from "./search.svelte";
import { createConnectionStore, probeServer, type ConnectionStore } from "./connection.svelte";
import { navigationStamp } from "$lib/lsp/stamp";
import { createLspStore, type LspStore } from "$lib/lsp/lsp.svelte";
import { reviewOrder } from "$lib/diff/reviewOrder";
import { canOverrideFileSplit } from "$lib/diff/fileMode";

// the domain stores, composed once at the app root and shared through svelte context
// so components read them without prop drilling or a process-global singleton.
export interface AppState {
  prefs: PrefsStore;
  ui: UiStore;
  diff: DiffStore;
  history: HistoryStore;
  review: ReviewStore;
  comments: CommentsStore;
  drafts: DraftsStore;
  analysis: AnalysisStore;
  cursor: CursorStore;
  search: SearchStore;
  searchAll: SearchAllStore;
  lsp: LspStore;
  connection: ConnectionStore;
  commentFocus: CommentFocus;
  filePicker: FilePicker;
}

const KEY = Symbol("nittle-app-state");

// the durable Review Record for this launch is selected by the ?review= query.
function reviewIdFromUrl(): string | undefined {
  if (typeof location === "undefined") return undefined;
  return new URLSearchParams(location.search).get("review") ?? undefined;
}

export function createAppState(reviewId = reviewIdFromUrl()): AppState {
  const prefs = createPrefsStore();
  const ui = createUiStore();
  const analysis = createAnalysisStore();
  const diff = createDiffStore({
    getDiff,
    switchTarget,
    full: () => prefs.fullFile,
    ignoreWhitespace: () => prefs.ignoreWhitespace,
    hidden: (path) => prefs.hideTests && analysis.fileFor(path)?.isTest === true,
  });
  const review = createReviewStore(undefined, reviewId);
  const currentDiff = (): DiffResult | null => {
    const state = diff.state;
    return state.status === "ready" ? state.diff : null;
  };
  const comments = createCommentsStore(review, currentDiff);
  const drafts = createDraftsStore();
  ui.setAddExtendedHandler((from, to) => drafts.move(addDraftKey(from), addDraftKey(to)));
  const cursor = createCursorStore({
    files: () => (prefs.fileOrder === "review" ? reviewOrder(diff.files, analysis.scorecard) : diff.files),
    defaultSplit: (file) => prefs.split && canOverrideFileSplit(file, diff.meta?.mode),
    activePath: () => ui.activeFile,
    follow: (path) => ui.followFile(path),
    unhide: (path) => showIfHidden({ diff, prefs }, { path, side: "new" }),
    open: (path) => ui.requestOpen(path),
  });
  const goToHit = (hit: SearchHit): void => {
    showIfHidden({ diff, prefs }, hit);
    cursor.goToHit(hit);
  };
  const search = createSearchStore({
    file: (path) => diff.files.find((file) => file.path === path),
    cursorPos: () => cursor.pos,
    goToLine: cursor.goToLine,
  });
  const lsp = createLspStore({
    files: () => diff.files,
    goToHit,
    markJump: () => cursor.markJump(undefined),
    placeCursor: (hit) => void cursor.placeAt(hit.path, hit.side, hit.line),
    currentDiffPos: () => {
      if (cursor.pos) return cursor.pos;
      const path = ui.activeFile ?? diff.files[0]?.path;
      return path ? { path, side: "new", line: 1 } : null;
    },
    stamp: () => navigationStamp(cursor, ui),
    closeSearch: () => {
      search.close();
      searchAll.close();
    },
  });
  const searchAll = createSearchAllStore({
    jump: (hit) => {
      if (searchAll.scope === "repo") {
        lsp.jump({ path: hit.path, absolutePath: hit.path, inRepo: true, side: hit.side, line: hit.line, character: hit.ranges[0]?.[0] ?? 0 });
      } else {
        lsp.closeViewer();
        goToHit(hit);
      }
    },
  });
  const commentFocus = createCommentFocus({ comments: () => comments.anchored, pos: () => visibleCursor(cursor.pos, ui.activeFile) });
  const filePicker = createFilePicker({ files: () => diff.files.map((file) => file.path), jump: cursor.goToFile });
  // when the same review's server comes back, catch up on the record through the guarded poll.
  // the diff is left alone: refreshing it could unmount an open editor and lose its text.
  const connection = createConnectionStore({
    probe: probeServer,
    pageReviewId: () => review.reviewId,
    onRecover: () => {
      void review.poll();
      void drafts.flush();
    },
  });
  const history = createHistoryStore({
    fetchHistory: getHistory,
    switchTarget: (spec) => diff.switchTarget(spec),
    onSwitched: () => {
      lsp.closeViewer();
      lsp.clearHistory();
      lsp.hover.close();
      lsp.references.close();
      const first = diff.files[0];
      if (first) ui.selectFile(first.path);
    },
  });
  return { prefs, ui, diff, history, review, comments, drafts, analysis, cursor, search, searchAll, lsp, connection, commentFocus, filePicker };
}

// for leaf components that also render without an app root (unit tests).
export function tryGetAppState(): AppState | undefined {
  return getContext<AppState | undefined>(KEY);
}

// call during component init at the app root.
export function setAppState(state: AppState): AppState {
  return setContext(KEY, state);
}

export function getAppState(): AppState {
  const state = getContext<AppState | undefined>(KEY);
  if (!state) throw new Error("app state was not provided — call setAppState at the app root");
  return state;
}
