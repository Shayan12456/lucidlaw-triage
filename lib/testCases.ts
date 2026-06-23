// ---------------------------------------------------------------------------
// lib/testCases.ts
//
// The five test inputs the brief requires the prototype to handle. We keep them
// in one shared module so the UI (the one-click demo buttons) and our docs/tests
// all reference the exact same strings — no risk of a typo drifting between the
// demo and the requirement.
// ---------------------------------------------------------------------------

import type { Category } from "@/lib/schema";

export interface TestCase {
  /** Short label shown on the demo button. */
  label: string;
  /** The exact plain-language input from the brief. */
  input: string;
  /** A human note about what this case is meant to exercise (for docs/UI hints). */
  note: string;
  /**
   * The category we expect for a correct classification. `null` for the
   * deliberately-ambiguous case, where any reasonable category with low
   * confidence + a clarifying question is acceptable.
   */
  expectedCategory: Category | null;
}

export const TEST_CASES: TestCase[] = [
  {
    label: "Test 1 — Bond / Adelaide",
    input:
      "My landlord in Adelaide is refusing to return my bond even though I left the place clean. It's been 6 weeks.",
    note: "Tenancy & housing; jurisdiction should resolve to South Australia.",
    expectedCategory: "tenancy_and_housing",
  },
  {
    label: "Test 2 — Redundancy",
    input:
      "I was made redundant last week with no notice and they haven't paid out my leave. I've worked there for four years.",
    note: "Employment; no state mentioned -> default jurisdiction.",
    expectedCategory: "employment",
  },
  {
    label: "Test 3 — Faulty laptop",
    input:
      "I bought a laptop three months ago and the screen has completely failed. The store is refusing to refund or replace it.",
    note: "Consumer rights; no state mentioned -> default jurisdiction.",
    expectedCategory: "consumer_rights",
  },
  {
    label: "Test 4 — Separation",
    input:
      "My partner and I are separating. We have two kids and we can't agree on where they'll live.",
    note: "Family law; involves children -> expect escalation to a professional.",
    expectedCategory: "family_law",
  },
  {
    label: "Test 5 — Driveway (ambiguous)",
    input: "Someone keeps parking in my driveway and I can't get them to stop.",
    note: "Deliberately ambiguous — should be handled gracefully with low confidence and a clarifying question.",
    expectedCategory: null,
  },
];
