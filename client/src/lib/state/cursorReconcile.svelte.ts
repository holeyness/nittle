import { untrack } from "svelte";
import { getAppState } from "./context";

// keep the cursor on its line (or the nearest one) and a listed file selected whenever the files
// change. call during init.
export function useCursorReconcile(): void {
  const { diff, cursor, ui, search } = getAppState();
  $effect(() => {
    void diff.files;
    untrack(() => {
      cursor.reconcile();
      const listed = (path: string | null): boolean => diff.files.some((file) => file.path === path);
      if (search.open && !listed(search.path)) search.close();
      if (!ui.activeFile || listed(ui.activeFile)) return;
      const first = diff.files[0];
      if (first) ui.selectFile(first.path);
      else ui.followFile(null);
    });
  });
}
