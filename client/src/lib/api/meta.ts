import type { CompilePromptResponse, FileContentResponse } from "$types";
import { apiGet } from "./http";

// GET /api/compile → the compiled review prompt; an explicit summary overrides the record's.
export function compile(summary?: string, signal?: AbortSignal): Promise<CompilePromptResponse> {
  const query = summary?.trim() ? `?summary=${encodeURIComponent(summary)}` : "";
  return apiGet<CompilePromptResponse>(`/api/compile${query}`, signal);
}

export function getFile(path: string, signal?: AbortSignal): Promise<FileContentResponse> {
  return apiGet<FileContentResponse>(`/api/file?path=${encodeURIComponent(path)}`, signal);
}

// url serving a repo file's raw bytes (markdown images) — referenced directly, not fetched.
export function rawUrl(path: string): string {
  return `/api/raw?path=${encodeURIComponent(path)}`;
}
