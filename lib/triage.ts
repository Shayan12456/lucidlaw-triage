// ---------------------------------------------------------------------------
// lib/triage.ts
//
// The orchestration + validation layer — the brain of the prototype, written so
// it can be fully unit-tested WITHOUT calling the real Claude API.
//
// Design (the key idea):
//   - `classifySituation` does the orchestration: build the prompt, ask a
//     "TriageModel" to classify, then validate + clean up the result.
//   - `TriageModel` is a tiny one-method interface — the ONLY thing
//     `classifySituation` depends on. In production we use `claudeTriageModel`,
//     which talks to the real Claude API. In tests we pass a FAKE TriageModel
//     that returns canned data. This "dependency injection" seam is why the
//     logic is deterministic and testable (the same approach used in the user's
//     other backend).
//   - `buildTriageResult` is a pure function: raw model output in, validated and
//     normalised TriageResult out. Every branch is unit-tested.
//
// TS-vs-JS note: the interface + injection pattern below is something TypeScript
// makes safe and ergonomic. The compiler guarantees any fake we pass in tests
// has exactly the right shape, so the tests can't silently drift from reality.
// ---------------------------------------------------------------------------

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

import { TriageSchema, type TriageResult } from "@/lib/schema";
import { SYSTEM_PROMPT, buildUserContent } from "@/lib/prompt";
import { normalizeJurisdiction } from "@/lib/jurisdiction";
import { TRIAGE_MODEL } from "@/lib/claude";

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

// The categories of failure the engine can produce. The HTTP layer maps each
// to a status code. Using a small union (instead of magic strings scattered
// around) means the compiler checks we handle them consistently.
export type TriageErrorKind =
  | "invalid_input" // The user's text was empty/too long — a 400.
  | "bad_model_output" // Claude replied but it didn't match our schema — a 502.
  | "auth" // API key invalid/missing permission — a 500/502.
  | "rate_limit" // Too many requests — a 429.
  | "overloaded" // Claude temporarily overloaded — a 503.
  | "upstream"; // Any other failure talking to Claude — a 502.

/**
 * A single, typed error type for everything triage can go wrong with. Carrying a
 * `kind` lets the API route translate failures into the right HTTP status and a
 * friendly message, without string-matching on error text.
 */
export class TriageError extends Error {
  public readonly kind: TriageErrorKind;

  constructor(kind: TriageErrorKind, message: string) {
    super(message);
    this.name = "TriageError";
    this.kind = kind;
  }
}

// ---------------------------------------------------------------------------
// The injectable model seam
// ---------------------------------------------------------------------------

/**
 * The single capability `classifySituation` needs from "a model": given the
 * system prompt and the user content, return the model's *raw* structured
 * output (typed as `unknown` — we validate it ourselves before trusting it).
 */
export interface TriageModel {
  classify(system: string, userContent: string): Promise<unknown>;
}

/**
 * Production implementation of `TriageModel`, backed by the real Claude API.
 *
 * It uses Claude's structured-output feature: `zodOutputFormat(TriageSchema)`
 * constrains the model to our JSON contract, and `messages.parse(...)` returns
 * the already-parsed object on `parsed_output`. We still re-validate downstream
 * for defence in depth.
 *
 * Any SDK/network error is translated into a typed `TriageError` so callers
 * never have to know about Anthropic's internal error classes.
 *
 * @param client - A configured Anthropic client (see lib/claude.ts).
 */
export function claudeTriageModel(client: Anthropic): TriageModel {
  return {
    async classify(system: string, userContent: string): Promise<unknown> {
      try {
        // Ask Claude to classify, forcing the response into our schema.
        const message = await client.messages.parse({
          model: TRIAGE_MODEL,
          // Small, bounded output — a single JSON object. Keeps it fast/cheap.
          max_tokens: 1024,
          // `effort: "low"` keeps latency down; classification doesn't need deep
          // reasoning, and our system prompt carries all the rules.
          output_config: {
            effort: "low",
            format: zodOutputFormat(TriageSchema),
          },
          system,
          messages: [{ role: "user", content: userContent }],
        });

        // `parsed_output` is null if the model's reply couldn't be parsed into
        // the schema. Treat that as bad output rather than returning null.
        if (message.parsed_output == null) {
          throw new TriageError(
            "bad_model_output",
            "Claude did not return a result matching the expected format.",
          );
        }

        return message.parsed_output;
      } catch (error) {
        // Re-throw our own errors unchanged.
        if (error instanceof TriageError) throw error;

        // Translate Anthropic's typed errors into our taxonomy. Checking
        // instances (not message strings) is robust to wording changes.
        if (error instanceof Anthropic.AuthenticationError) {
          throw new TriageError("auth", "Authentication with Claude failed — check the API key.");
        }
        if (error instanceof Anthropic.PermissionDeniedError) {
          throw new TriageError("auth", "The API key lacks permission for this model.");
        }
        if (error instanceof Anthropic.RateLimitError) {
          throw new TriageError("rate_limit", "Claude is rate-limiting requests — please retry shortly.");
        }
        // 529 Overloaded comes through as a typed error class.
        if (error instanceof Anthropic.InternalServerError && error.status === 529) {
          throw new TriageError("overloaded", "Claude is temporarily overloaded — please retry shortly.");
        }
        // Anything else from the SDK: treat as an upstream failure.
        const detail = error instanceof Error ? error.message : "Unknown error";
        throw new TriageError("upstream", `Failed to reach Claude: ${detail}`);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Pure validation + normalisation
// ---------------------------------------------------------------------------

// We never let `confidence` escape the 0–1 range, regardless of what the model
// emits. This is the runtime enforcement the schema can't express on the wire.
// Exported so it can be unit-tested directly (the schema rejects NaN before it
// reaches buildTriageResult, so the non-finite guard is best tested in isolation).
export function clampConfidence(value: number): number {
  // Guard non-finite values (NaN/Infinity) — fall back to a neutral 0.5.
  if (!Number.isFinite(value)) return 0.5;
  // Clamp into [0, 1], then round to 2 decimals for clean display.
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Turn *raw* model output into a trusted `TriageResult`.
 *
 * Steps:
 *   1. Validate the shape against `TriageSchema` (throws `bad_model_output` if
 *      it doesn't match — this is our safety net even though the SDK already
 *      parsed it).
 *   2. Clamp `confidence` into [0, 1].
 *   3. Normalise `jurisdiction` to a canonical Australian state (or the default).
 *
 * @param raw - The `parsed_output` returned by a TriageModel.
 */
export function buildTriageResult(raw: unknown): TriageResult {
  // 1) Validate. `safeParse` returns a result object instead of throwing, so we
  //    can attach our own typed error with a helpful message.
  const parsed = TriageSchema.safeParse(raw);
  if (!parsed.success) {
    throw new TriageError(
      "bad_model_output",
      `Model output did not match the triage schema: ${parsed.error.message}`,
    );
  }

  const result = parsed.data;

  // 2 & 3) Return a cleaned-up copy. We never mutate the parsed object directly;
  // we build a fresh one so the transformation is explicit and easy to follow.
  return {
    ...result,
    confidence: clampConfidence(result.confidence),
    jurisdiction: normalizeJurisdiction(result.jurisdiction),
  };
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

// A sane upper bound on input length. Long enough for a detailed description,
// short enough to avoid abuse / runaway token costs.
export const MAX_INPUT_LENGTH = 2000;

/**
 * Classify a person's plain-language situation into a validated TriageResult.
 *
 * This is the function the API route calls. It is intentionally small: validate
 * the input, build the prompt, delegate the model call to the injected
 * `TriageModel`, then validate/normalise the result.
 *
 * @param input - The user's plain-language description.
 * @param model - The model implementation (real Claude in prod, fake in tests).
 */
export async function classifySituation(input: string, model: TriageModel): Promise<TriageResult> {
  // Defensive input validation. The route validates too, but keeping it here
  // means the core function is safe to call from anywhere.
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    throw new TriageError("invalid_input", "Please describe your situation so we can help.");
  }
  if (trimmed.length > MAX_INPUT_LENGTH) {
    throw new TriageError(
      "invalid_input",
      `That description is a little long — please keep it under ${MAX_INPUT_LENGTH} characters.`,
    );
  }

  // Build the two prompt pieces and ask the model to classify.
  const raw = await model.classify(SYSTEM_PROMPT, buildUserContent(trimmed));

  // Validate + normalise before returning.
  return buildTriageResult(raw);
}
