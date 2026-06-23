// ---------------------------------------------------------------------------
// __tests__/fixtures.ts
//
// Shared test helpers. NOT a test suite itself — Jest only runs files matching
// `*.test.ts(x)`, so this `fixtures.ts` is safely importable from the suites.
// ---------------------------------------------------------------------------

import type { TriageResult } from "@/lib/schema";

/**
 * Build a complete, valid TriageResult, with any fields overridden for the
 * specific test. Having one factory keeps every test starting from a known-good
 * baseline so each test only has to express what's *different*.
 */
export function makeResult(overrides: Partial<TriageResult> = {}): TriageResult {
  return {
    category: "tenancy_and_housing",
    jurisdiction: "South Australia",
    confidence: 0.9,
    urgency: "medium",
    summary: "We understand your bond hasn't been returned yet.",
    suggested_next_step: "We can help you ask your landlord for your bond back.",
    escalate_to_professional: false,
    needs_clarification: false,
    clarifying_question: null,
    detected_state: "Adelaide",
    ...overrides,
  };
}
