// ---------------------------------------------------------------------------
// lib/jurisdiction.ts
//
// Pure (no side effects, no network) helpers for normalising an Australian
// jurisdiction string into a canonical state/territory name.
//
// The Claude model does the primary jurisdiction *detection* from the user's
// text (guided by the system prompt). This module is the deterministic
// "clean-up" pass that runs on the model's answer: it maps cities, abbreviations
// and loose spellings onto the eight canonical names, and falls back to the
// agreed default when nothing matches. Because it's pure, we can unit-test every
// branch without any API calls.
//
// Why a separate, deterministic layer? Two reasons:
//   1. Consistency — the UI and downstream systems should always see one of a
//      fixed set of strings, never "SA" one time and "South Australia" the next.
//   2. Testability — pure functions are trivial to test exhaustively, which is
//      exactly the rigor this project calls for.
// ---------------------------------------------------------------------------

import { DEFAULT_JURISDICTION } from "@/lib/schema";

// The eight canonical Australian state/territory names we normalise to.
export const AUSTRALIAN_STATES = [
  "New South Wales",
  "Victoria",
  "Queensland",
  "South Australia",
  "Western Australia",
  "Tasmania",
  "Northern Territory",
  "Australian Capital Territory",
] as const;

export type AustralianState = (typeof AUSTRALIAN_STATES)[number];

// A lookup table from many possible inputs (lowercased) to the canonical name.
// We include: full names, common abbreviations, and the capital city of each
// state/territory (since people describe *where* they are by city far more often
// than by state — e.g. the brief's Test 1 says "Adelaide", not "South Australia").
const ALIASES: Record<string, AustralianState> = {
  // New South Wales
  "new south wales": "New South Wales",
  nsw: "New South Wales",
  sydney: "New South Wales",
  // Victoria
  victoria: "Victoria",
  vic: "Victoria",
  melbourne: "Victoria",
  // Queensland
  queensland: "Queensland",
  qld: "Queensland",
  brisbane: "Queensland",
  "gold coast": "Queensland",
  // South Australia
  "south australia": "South Australia",
  sa: "South Australia",
  adelaide: "South Australia",
  // Western Australia
  "western australia": "Western Australia",
  wa: "Western Australia",
  perth: "Western Australia",
  // Tasmania
  tasmania: "Tasmania",
  tas: "Tasmania",
  hobart: "Tasmania",
  // Northern Territory
  "northern territory": "Northern Territory",
  nt: "Northern Territory",
  darwin: "Northern Territory",
  // Australian Capital Territory
  "australian capital territory": "Australian Capital Territory",
  act: "Australian Capital Territory",
  canberra: "Australian Capital Territory",
};

/**
 * Normalise a raw jurisdiction/state signal into a canonical Australian
 * state/territory name, or the agreed default when nothing matches.
 *
 * The matching strategy, in order:
 *   1. If the input is empty/null -> default.
 *   2. Exact alias match on the trimmed, lowercased input (fast, precise).
 *   3. Substring scan — checks whether any known alias appears *within* the
 *      input (so "I live in the Adelaide hills" still resolves to South
 *      Australia). We sort aliases longest-first so "new south wales" wins over
 *      a stray "wales", and multi-word names are matched before short ones.
 *   4. No match -> default.
 *
 * @param raw - The model's detected jurisdiction string (may already be a
 *              canonical name, a city, an abbreviation, or junk).
 * @returns A canonical state/territory name, or DEFAULT_JURISDICTION.
 */
export function normalizeJurisdiction(raw: string | null | undefined): string {
  // Guard against null/undefined/empty — nothing to normalise.
  if (!raw) return DEFAULT_JURISDICTION;

  // Lowercase + trim so "  Adelaide " and "adelaide" are treated the same.
  const text = raw.toLowerCase().trim();
  if (text.length === 0) return DEFAULT_JURISDICTION;

  // If the model already returned the exact default string, keep it as-is.
  if (text === DEFAULT_JURISDICTION.toLowerCase()) return DEFAULT_JURISDICTION;

  // 2) Exact alias match — the common, clean case.
  const exact = ALIASES[text];
  if (exact) return exact;

  // 3) Substring scan. Sort alias keys longest-first so the most specific match
  //    wins (e.g. "south australia" before "australia"-like fragments).
  const keysByLength = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
  for (const key of keysByLength) {
    // Use a word-boundary-aware check for very short keys (abbreviations like
    // "sa"/"wa"/"act") to avoid false positives inside ordinary words; for
    // longer keys a plain substring check is safe and more forgiving.
    if (key.length <= 3) {
      // Match the abbreviation only when it stands alone as a word.
      const wordBoundary = new RegExp(`\\b${key}\\b`);
      if (wordBoundary.test(text)) return ALIASES[key];
    } else if (text.includes(key)) {
      return ALIASES[key];
    }
  }

  // 4) Nothing recognised — fall back to the agreed default.
  return DEFAULT_JURISDICTION;
}
