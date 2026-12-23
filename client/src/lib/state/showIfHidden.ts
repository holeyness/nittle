// links into the diff (search hits, back/forward, moved code, the scorecard) can point at a test the reader hid.

import type { SearchHit } from "$types";
import type { AppState } from "./context";
import { resolveHitFile } from "./cursorHit";

export function showIfHidden({ diff, prefs }: Pick<AppState, "diff" | "prefs">, target: Pick<SearchHit, "path" | "side">): void {
  if (resolveHitFile(diff.hiddenFiles, target)) prefs.setHideTests(false);
}
