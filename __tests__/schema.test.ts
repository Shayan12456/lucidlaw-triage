// ---------------------------------------------------------------------------
// __tests__/schema.test.ts
//
// Tests the JSON contract (lib/schema.ts). The schema is the single source of
// truth for the output shape, so we verify it accepts well-formed results and
// rejects every kind of malformed one. If these pass, downstream code can trust
// that anything which validates has exactly the expected fields and types.
// ---------------------------------------------------------------------------

import { TriageSchema, CATEGORIES, CATEGORY_LABELS, DEFAULT_JURISDICTION } from "@/lib/schema";
import { makeResult } from "./fixtures";

describe("TriageSchema", () => {
  it("accepts a fully-formed, valid result (happy path)", () => {
    const result = TriageSchema.safeParse(makeResult());
    expect(result.success).toBe(true);
  });

  it("accepts null for the optional-but-present nullable fields", () => {
    const result = TriageSchema.safeParse(
      makeResult({ clarifying_question: null, detected_state: null }),
    );
    expect(result.success).toBe(true);
  });

  it("rejects an object missing a required field (no category)", () => {
    // Build a valid object, then strip `category` to simulate bad model output.
    const { category: _omitted, ...withoutCategory } = makeResult();
    const result = TriageSchema.safeParse(withoutCategory);
    expect(result.success).toBe(false);
  });

  it("rejects a category outside the four allowed values", () => {
    const result = TriageSchema.safeParse(makeResult({ category: "criminal_law" as never }));
    expect(result.success).toBe(false);
  });

  it("rejects an urgency outside low/medium/high", () => {
    const result = TriageSchema.safeParse(makeResult({ urgency: "urgent" as never }));
    expect(result.success).toBe(false);
  });

  it("rejects a confidence that is not a number", () => {
    const result = TriageSchema.safeParse(makeResult({ confidence: "high" as never }));
    expect(result.success).toBe(false);
  });

  it("rejects a non-boolean escalate flag", () => {
    const result = TriageSchema.safeParse(
      makeResult({ escalate_to_professional: "yes" as never }),
    );
    expect(result.success).toBe(false);
  });
});

describe("category metadata", () => {
  it("provides a human label for every category (no gaps)", () => {
    for (const category of CATEGORIES) {
      expect(CATEGORY_LABELS[category]).toBeTruthy();
    }
  });

  it("exposes exactly the four launch categories", () => {
    expect(CATEGORIES).toHaveLength(4);
  });

  it("uses the brief's exact default jurisdiction wording", () => {
    expect(DEFAULT_JURISDICTION).toBe("Australia — state not specified");
  });
});
