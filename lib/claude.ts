// ---------------------------------------------------------------------------
// lib/claude.ts
//
// A tiny factory that builds the Anthropic (Claude) SDK client.
//
// We isolate client creation here for two reasons:
//   1. Fail fast & clearly — if the API key is missing we throw a descriptive
//      error at startup of a request rather than a cryptic 401 deep in the SDK.
//   2. Testability — the rest of the code (classifySituation) accepts an
//      injected client, so unit tests pass a fake and never construct a real one
//      or touch the network. This factory is only used by the live API route.
// ---------------------------------------------------------------------------

import Anthropic from "@anthropic-ai/sdk";

// The model we use. The brief requires "claude-sonnet-4-5 or later"; we use
// Sonnet 4.6 — fast, cost-effective, well-suited to classification, and it
// supports structured outputs (guaranteed-valid JSON), which this engine relies
// on. Centralised here so there is exactly one place to change the model.
export const TRIAGE_MODEL = "claude-sonnet-4-6";

/**
 * Create a configured Anthropic client.
 *
 * @throws Error if ANTHROPIC_API_KEY is not set in the environment. We surface
 *         this as a clear, actionable message instead of letting the request
 *         fail later with an opaque auth error.
 */
export function createClaudeClient(): Anthropic {
  // Read the key from the environment. On Vercel this comes from the project's
  // Environment Variables; locally it comes from `.env.local`.
  const apiKey = process.env.ANTHROPIC_API_KEY;

  // Guard: no key means we cannot talk to Claude at all. Fail loudly and early.
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it to .env.local (local) or the project's environment variables (Vercel).",
    );
  }

  // The SDK reads ANTHROPIC_API_KEY from the environment automatically, but we
  // pass it explicitly so the intent is obvious and the guard above is meaningful.
  return new Anthropic({ apiKey });
}
