// ---------------------------------------------------------------------------
// lib/schema.ts
//
// This file defines THE most important thing in the whole prototype: the exact
// shape of the JSON the triage engine returns. The brief mandates a specific
// structure, so we encode it once, here, as a single source of truth.
//
// We use "Zod" — a TypeScript-first schema library. A Zod schema does two jobs
// for us at once:
//   1. It validates data at *runtime* (when the program is actually running and
//      receiving unpredictable model output), throwing if the data is malformed.
//   2. It produces a *compile-time* TypeScript type via `z.infer`, so the rest
//      of the code gets full autocomplete and type-checking for free.
//
// Why this matters (TS-vs-JS note for reviewers): in plain JavaScript you would
// either trust the model's output blindly or hand-write fragile `if` checks.
// With Zod + TypeScript, the contract is declared ONCE and both the runtime
// guard and the static type stay perfectly in sync. If we add a field here, the
// compiler immediately tells us everywhere that needs updating.
// ---------------------------------------------------------------------------

import { z } from "zod";

// The four launch categories, exactly as named in the brief. We keep them in a
// `const` tuple so we can reuse the list for the Zod enum, the prompt, and the
// UI labels without ever retyping the strings (single source of truth).
//
// `as const` tells TypeScript to treat this as a fixed, read-only tuple of those
// exact literal strings — not just "an array of strings". That precision is what
// lets `z.enum` below accept it.
export const CATEGORIES = [
  "tenancy_and_housing",
  "employment",
  "consumer_rights",
  "family_law",
] as const;

// A handy union type: `Category` is exactly one of the four strings above.
export type Category = (typeof CATEGORIES)[number];

// The three urgency levels the brief asks for.
export const URGENCY_LEVELS = ["low", "medium", "high"] as const;
export type Urgency = (typeof URGENCY_LEVELS)[number];

// The default jurisdiction string when the user mentions no Australian state.
// Defined once here so the prompt, the normalizer, and tests all agree on the
// exact wording (the brief specifies this phrasing).
export const DEFAULT_JURISDICTION = "Australia — state not specified";

// ---------------------------------------------------------------------------
// The Zod schema for a triage result.
//
// Each `.describe(...)` is sent to Claude as part of the JSON schema, so it
// doubles as inline guidance to the model about what each field means. The
// system prompt (lib/prompt.ts) carries the detailed rules; these descriptions
// are the quick reminders attached directly to the contract.
//
// Note on constraints: Anthropic's structured-output feature does NOT support
// numeric min/max inside the wire schema, so we deliberately keep `confidence`
// as a plain number here and clamp it to the 0–1 range in lib/triage.ts after
// parsing. Keeping the schema "loose" also means a slightly out-of-range value
// from the model won't blow up parsing — we normalize it ourselves instead.
// ---------------------------------------------------------------------------
export const TriageSchema = z.object({
  // The single best-fit category. Always one of the four — the brief requires
  // the classifier to commit to a category even when the input is ambiguous.
  category: z
    .enum(CATEGORIES)
    .describe(
      "The single best-fit legal category. Must be exactly one of the four allowed values, even if the situation is ambiguous.",
    ),

  // The Australian state/territory if mentioned or strongly implied (including
  // via a city, e.g. Adelaide -> South Australia), otherwise the default string.
  jurisdiction: z
    .string()
    .describe(
      'The Australian state or territory (e.g. "South Australia"). If none is mentioned or implied, use exactly "Australia — state not specified".',
    ),

  // The model's honest self-assessed confidence in the classification, 0–1.
  confidence: z
    .number()
    .describe(
      "A number between 0 and 1 reflecting how confident the classification is. Lower it when the situation is vague or could fit multiple categories.",
    ),

  // How time-sensitive the matter appears.
  urgency: z
    .enum(URGENCY_LEVELS)
    .describe(
      "How time-sensitive the matter is: 'high' for safety risks or hard deadlines, 'medium' for time-sensitive but non-emergency, 'low' for informational or unclear.",
    ),

  // One warm, plain-language sentence summarising the situation. No jargon, no
  // combative language (see brand-voice rules in the system prompt).
  summary: z
    .string()
    .describe(
      "One warm, plain-language sentence summarising the person's situation in LucidLaw's supportive voice. No legal jargon, no combative language.",
    ),

  // One sentence directing the user toward a concrete, calm next action.
  suggested_next_step: z
    .string()
    .describe(
      "One plain-language sentence guiding the person toward a helpful next action, in LucidLaw's supportive voice.",
    ),

  // Whether the matter is complex/high-stakes enough to need a professional now.
  escalate_to_professional: z
    .boolean()
    .describe(
      "True if the matter is complex or high-stakes enough that the person should speak with a verified professional promptly.",
    ),

  // ---- Extra fields (the brief says additional fields are welcome) ----------

  // When the input is too ambiguous to classify confidently (e.g. the brief's
  // Test 5), we set this true rather than pretending to be certain.
  needs_clarification: z
    .boolean()
    .describe(
      "True when the situation is too ambiguous to classify confidently and more detail is needed from the person.",
    ),

  // A gentle question to ask when `needs_clarification` is true; null otherwise.
  // `.nullable()` means the value is `string | null` and is always present —
  // the model must emit `null` when there's nothing to ask, which is more
  // predictable than an optional field that might be missing entirely.
  clarifying_question: z
    .string()
    .nullable()
    .describe(
      "A single, gentle clarifying question to ask the person when needs_clarification is true; otherwise null.",
    ),

  // The raw state/territory signal the model detected, for transparency; null if
  // none. This lets the UI show *why* a jurisdiction was chosen.
  detected_state: z
    .string()
    .nullable()
    .describe(
      "The specific state/territory signal detected in the text (e.g. a city or state name), or null if none was found.",
    ),
});

// The compile-time TypeScript type for a triage result, derived directly from
// the schema above. Used throughout the app (UI props, function returns, tests).
export type TriageResult = z.infer<typeof TriageSchema>;

// Human-friendly labels for each category, used by the UI. Kept next to the
// category definition so they never drift out of sync.
export const CATEGORY_LABELS: Record<Category, string> = {
  tenancy_and_housing: "Tenancy & Housing",
  employment: "Employment",
  consumer_rights: "Consumer Rights",
  family_law: "Family Law",
};
