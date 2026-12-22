import { highlighter } from "./highlighter";
import { runHighlightJob, type HighlightJob } from "./highlightJobs";

void highlighter();

self.onmessage = async ({ data }: MessageEvent<{ id: number; job: HighlightJob }>) => {
  try {
    self.postMessage({ id: data.id, result: await runHighlightJob(data.job) });
  } catch (error) {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) });
  }
};
