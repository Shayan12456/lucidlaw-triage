// ---------------------------------------------------------------------------
// app/api/triage/route.ts
//
// The HTTP endpoint the browser calls: POST /api/triage with { "input": "..." }.
//
// This is deliberately THIN. All the real work (prompting, calling Claude,
// validating) lives in lib/triage.ts. This file's only jobs are:
//   1. Read and validate the request body.
//   2. Create the real Claude client and run the classifier.
//   3. Translate success/failure into the right HTTP status + JSON.
//
// Keeping the logic out of the route is what makes the logic unit-testable
// without spinning up a server (see __tests__/triage.test.ts), and keeps this
// file easy to read.
// ---------------------------------------------------------------------------

import { createClaudeClient } from "@/lib/claude";
import { classifySituation, claudeTriageModel, TriageError, type TriageErrorKind } from "@/lib/triage";

// The Anthropic SDK needs the Node.js runtime (not the Edge runtime), so we say
// so explicitly. Without this, Next might try to run the route on Edge and the
// SDK would fail.
export const runtime = "nodejs";

// Map each internal error kind to an HTTP status code. Centralising this keeps
// the mapping in one obvious place. (`Record<...>` makes the compiler ensure we
// cover every kind — add a new kind and TypeScript flags the missing entry.)
const STATUS_BY_KIND: Record<TriageErrorKind, number> = {
  invalid_input: 400, // Client sent something we can't use.
  bad_model_output: 502, // We reached Claude but its reply was unusable.
  auth: 502, // Server-side key/permission problem (not the caller's fault).
  rate_limit: 429, // Too many requests upstream.
  overloaded: 503, // Claude temporarily overloaded.
  upstream: 502, // Generic upstream failure.
};

/**
 * Handle POST /api/triage.
 *
 * @param request - The incoming HTTP request. We expect a JSON body of the
 *                  shape { input: string }.
 */
export async function POST(request: Request): Promise<Response> {
  // --- 1. Parse the JSON body safely. A malformed body is a client error. ---
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  // Pull out `input` and check it's a non-empty string before doing anything
  // expensive. We narrow `unknown` -> the shape we expect, the safe TS way.
  const input =
    typeof body === "object" && body !== null && "input" in body
      ? (body as { input: unknown }).input
      : undefined;

  if (typeof input !== "string" || input.trim().length === 0) {
    return Response.json(
      { error: "Please include a non-empty 'input' string describing the situation." },
      { status: 400 },
    );
  }

  // --- 2 & 3. Run the classifier and translate the outcome. ------------------
  try {
    // Build the real Claude-backed model. (createClaudeClient throws if the API
    // key is missing — caught below and surfaced as a clear 500.)
    const client = createClaudeClient();
    const model = claudeTriageModel(client);

    // The one line that matters: classify the situation.
    const result = await classifySituation(input, model);

    // Success — return the structured JSON exactly as the brief specifies.
    return Response.json(result, { status: 200 });
  } catch (error) {
    // Our own typed errors carry a `kind` we can map to a status + safe message.
    if (error instanceof TriageError) {
      const status = STATUS_BY_KIND[error.kind];
      return Response.json({ error: error.message, kind: error.kind }, { status });
    }

    // A missing API key (thrown by createClaudeClient) lands here. It's a server
    // configuration problem, so 500 — but we still return a clear message.
    if (error instanceof Error && error.message.includes("ANTHROPIC_API_KEY")) {
      return Response.json(
        { error: "The server is missing its Claude API key. Please set ANTHROPIC_API_KEY." },
        { status: 500 },
      );
    }

    // Anything truly unexpected. Never fail silently — log for the server
    // operator and return a generic message to the caller.
    console.error("Unexpected error in /api/triage:", error);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
