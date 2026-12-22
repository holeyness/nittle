// the `--wait --json` result: the durable review plus its open suggestion blocks, ready to apply.

import type { ReviewRecord, ReviewSuggestion } from "../types";
import { readReviewRecord } from "./reviewRecords";
import { loadReviewTarget } from "./reviewTarget";
import { collectSuggestions } from "./suggestionPrompt";
import { hasSuggestionFence } from "./suggestions";

interface SuggestionsResult { suggestions: ReviewSuggestion[]; suggestionsError?: string }

// the diff is re-read from the review's stored spec (absent means the working tree, never the
// display label in `ref`) so each block carries the lines it replaces.
function suggestionsFor(review: ReviewRecord): SuggestionsResult {
  const candidates = review.comments.filter((c) => c.line !== null && hasSuggestionFence(c.text));
  if (candidates.length === 0) return { suggestions: [] };
  try {
    const { diff } = loadReviewTarget(review.target.cwd, review.target.spec);
    const { suggestions, errors } = collectSuggestions(diff, candidates);
    return errors.length > 0 ? { suggestions, suggestionsError: errors.join("; ") } : { suggestions };
  } catch (error) {
    return { suggestions: [], suggestionsError: `could not read the review's diff: ${error instanceof Error ? error.message : String(error)}` };
  }
}

export function reviewResult(reviewId: string): SuggestionsResult & { review: ReviewRecord } {
  const review = readReviewRecord(reviewId);
  if (!review) throw new Error("review record not found");
  return { review, ...suggestionsFor(review) };
}
