// runs syntax highlighting in a worker, so tokenizing a large file never blocks the page.

import type { HighlightJob, HighlightResults } from "./highlightJobs";

interface Reply {
  id: number;
  result?: unknown;
  error?: string;
}

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (result: unknown) => void; reject: (error: Error) => void }>();

function start(): Worker {
  const started = new Worker(new URL("./highlight.worker.ts", import.meta.url), { type: "module" });
  started.onmessage = ({ data }: MessageEvent<Reply>) => {
    const job = pending.get(data.id);
    pending.delete(data.id);
    if (data.error === undefined) job?.resolve(data.result);
    else job?.reject(new Error(data.error));
  };
  started.onerror = () => {
    for (const job of pending.values()) job.reject(new Error("the highlight worker failed"));
    pending.clear();
    started.terminate();
    worker = null; // the next file tries again
  };
  return started;
}

// grammars and the regex engine take a moment to load; start before the first file needs them.
export function warmHighlighter(): void {
  worker ??= start();
}

export function highlight<J extends HighlightJob>(job: J): Promise<HighlightResults[J["kind"]]> {
  warmHighlighter();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    worker!.postMessage({ id, job });
    pending.set(id, { resolve: resolve as (result: unknown) => void, reject });
  });
}
