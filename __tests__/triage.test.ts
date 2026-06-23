// ---------------------------------------------------------------------------
// __tests__/triage.test.ts
//
// The most important test file: it exercises the engine's orchestration and
// validation (lib/triage.ts) WITHOUT touching the network, by injecting a fake
// `TriageModel`. This is what makes the core logic deterministic and fast to
// test.
//
// Covered:
//   - buildTriageResult: validation, confidence clamping, jurisdiction normalising
//   - classifySituation: happy path, input validation, error propagation
//   - the five brief test cases (with canned model output, so they're deterministic)
//   - claudeTriageModel: success, bad output, and Anthropic error -> TriageError mapping
// ---------------------------------------------------------------------------

import Anthropic from "@anthropic-ai/sdk";

import {
  buildTriageResult,
  classifySituation,
  claudeTriageModel,
  clampConfidence,
  TriageError,
  type TriageModel,
} from "@/lib/triage";
import { TEST_CASES } from "@/lib/testCases";
import { makeResult } from "./fixtures";

// A fake model that always returns the given raw value (cast through `unknown`
// so we can also feed it deliberately-malformed data in some tests).
function fakeModelReturning(raw: unknown): TriageModel {
  return { classify: async () => raw };
}

// A fake model that always throws the given error.
function fakeModelThrowing(error: unknown): TriageModel {
  return {
    classify: async () => {
      throw error;
    },
  };
}

// ---------------------------------------------------------------------------

describe("clampConfidence — the defensive range guard", () => {
  it("leaves an in-range value untouched (rounded to 2dp)", () => {
    expect(clampConfidence(0.912)).toBe(0.91);
  });
  it("clamps values above 1 down to 1", () => {
    expect(clampConfidence(1.7)).toBe(1);
  });
  it("clamps values below 0 up to 0", () => {
    expect(clampConfidence(-0.4)).toBe(0);
  });
  it("replaces non-finite values (NaN/Infinity) with a neutral 0.5", () => {
    expect(clampConfidence(NaN)).toBe(0.5);
    expect(clampConfidence(Infinity)).toBe(0.5);
  });
});

describe("buildTriageResult — validation & normalisation", () => {
  it("returns a clean result for valid raw output", () => {
    const result = buildTriageResult(makeResult());
    expect(result.category).toBe("tenancy_and_housing");
  });

  it("clamps an over-1 confidence down to 1", () => {
    const result = buildTriageResult(makeResult({ confidence: 1.7 }));
    expect(result.confidence).toBe(1);
  });

  it("clamps a negative confidence up to 0", () => {
    const result = buildTriageResult(makeResult({ confidence: -0.4 }));
    expect(result.confidence).toBe(0);
  });

  it("normalises the jurisdiction (city -> state)", () => {
    const result = buildTriageResult(makeResult({ jurisdiction: "Adelaide" }));
    expect(result.jurisdiction).toBe("South Australia");
  });

  it("normalises an unknown jurisdiction to the default", () => {
    const result = buildTriageResult(makeResult({ jurisdiction: "Atlantis" }));
    expect(result.jurisdiction).toBe("Australia — state not specified");
  });

  it("throws a bad_model_output error for malformed raw data", () => {
    expect(() => buildTriageResult({ nonsense: true })).toThrow(TriageError);
    try {
      buildTriageResult({ nonsense: true });
    } catch (error) {
      expect((error as TriageError).kind).toBe("bad_model_output");
    }
  });
});

describe("classifySituation — orchestration", () => {
  it("returns a validated result on the happy path", async () => {
    const model = fakeModelReturning(makeResult());
    const result = await classifySituation("My landlord won't return my bond.", model);
    expect(result.category).toBe("tenancy_and_housing");
    expect(result.jurisdiction).toBe("South Australia");
  });

  it("rejects empty input with an invalid_input error", async () => {
    const model = fakeModelReturning(makeResult());
    await expect(classifySituation("   ", model)).rejects.toMatchObject({
      kind: "invalid_input",
    });
  });

  it("rejects an over-long input", async () => {
    const model = fakeModelReturning(makeResult());
    const tooLong = "a".repeat(5000);
    await expect(classifySituation(tooLong, model)).rejects.toMatchObject({
      kind: "invalid_input",
    });
  });

  it("propagates an upstream error from the model unchanged", async () => {
    const model = fakeModelThrowing(new TriageError("rate_limit", "slow down"));
    await expect(classifySituation("valid text", model)).rejects.toMatchObject({
      kind: "rate_limit",
    });
  });
});

describe("the five required test cases (deterministic, via canned model output)", () => {
  // For each brief test case we feed the engine the model output it *should*
  // produce, and confirm the engine passes it through correctly. This proves the
  // pipeline handles each shape — the LIVE behaviour is demonstrated separately
  // on the deployed URL (and captured in the README).
  it.each(TEST_CASES.filter((tc) => tc.expectedCategory !== null))(
    "%s -> classifies to its expected category",
    async (testCase) => {
      const canned = makeResult({ category: testCase.expectedCategory! });
      const result = await classifySituation(testCase.input, fakeModelReturning(canned));
      expect(result.category).toBe(testCase.expectedCategory);
    },
  );

  it("Test 5 (ambiguous driveway) -> handled gracefully with a clarifying question", async () => {
    // The deliberately-ambiguous case: low confidence, needs_clarification true,
    // a gentle question. The engine should preserve all of that.
    const ambiguous = makeResult({
      category: "tenancy_and_housing", // best-fit (covers "neighbour issues")
      confidence: 0.4,
      urgency: "low",
      needs_clarification: true,
      clarifying_question: "Is the driveway part of a property you rent or own?",
      jurisdiction: "Australia — state not specified",
      detected_state: null,
    });
    const test5 = TEST_CASES.find((tc) => tc.expectedCategory === null)!;
    const result = await classifySituation(test5.input, fakeModelReturning(ambiguous));

    expect(result.needs_clarification).toBe(true);
    expect(result.clarifying_question).toBeTruthy();
    expect(result.confidence).toBeLessThan(0.6);
  });
});

describe("claudeTriageModel — the real-SDK adapter", () => {
  // Build a fake Anthropic client whose `messages.parse` runs the given function.
  // We cast through `unknown` because we only implement the one method we use.
  function fakeClient(parseImpl: () => Promise<unknown>): Anthropic {
    return { messages: { parse: parseImpl } } as unknown as Anthropic;
  }

  it("returns parsed_output on success", async () => {
    const client = fakeClient(async () => ({ parsed_output: makeResult() }));
    const model = claudeTriageModel(client);
    const raw = await model.classify("system", "user");
    expect(raw).toMatchObject({ category: "tenancy_and_housing" });
  });

  it("throws bad_model_output when parsed_output is null", async () => {
    const client = fakeClient(async () => ({ parsed_output: null }));
    const model = claudeTriageModel(client);
    await expect(model.classify("s", "u")).rejects.toMatchObject({ kind: "bad_model_output" });
  });

  it("maps an Anthropic auth error to a TriageError('auth')", async () => {
    // Object.create gives us a value that passes `instanceof` for the SDK's
    // error class, without needing to know its constructor signature.
    const authError = Object.create(Anthropic.AuthenticationError.prototype);
    const model = claudeTriageModel(fakeClient(async () => Promise.reject(authError)));
    await expect(model.classify("s", "u")).rejects.toMatchObject({ kind: "auth" });
  });

  it("maps an Anthropic rate-limit error to a TriageError('rate_limit')", async () => {
    const rateError = Object.create(Anthropic.RateLimitError.prototype);
    const model = claudeTriageModel(fakeClient(async () => Promise.reject(rateError)));
    await expect(model.classify("s", "u")).rejects.toMatchObject({ kind: "rate_limit" });
  });

  it("maps a 529 overloaded error to a TriageError('overloaded')", async () => {
    const overloaded = Object.create(Anthropic.InternalServerError.prototype);
    overloaded.status = 529;
    const model = claudeTriageModel(fakeClient(async () => Promise.reject(overloaded)));
    await expect(model.classify("s", "u")).rejects.toMatchObject({ kind: "overloaded" });
  });

  it("maps an unknown error to a TriageError('upstream')", async () => {
    const model = claudeTriageModel(fakeClient(async () => Promise.reject(new Error("boom"))));
    await expect(model.classify("s", "u")).rejects.toMatchObject({ kind: "upstream" });
  });
});
