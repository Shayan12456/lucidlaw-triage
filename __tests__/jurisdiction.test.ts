// ---------------------------------------------------------------------------
// __tests__/jurisdiction.test.ts
//
// Tests the deterministic jurisdiction normaliser (lib/jurisdiction.ts). Because
// it's a pure function, we can exhaustively cover its branches: canonical names,
// cities, abbreviations, case-insensitivity, substring matches, the
// word-boundary guard for short abbreviations, and the default fallback.
// ---------------------------------------------------------------------------

import { normalizeJurisdiction } from "@/lib/jurisdiction";
import { DEFAULT_JURISDICTION } from "@/lib/schema";

describe("normalizeJurisdiction — city to state", () => {
  it.each([
    ["Adelaide", "South Australia"],
    ["Sydney", "New South Wales"],
    ["Melbourne", "Victoria"],
    ["Brisbane", "Queensland"],
    ["Perth", "Western Australia"],
    ["Hobart", "Tasmania"],
    ["Darwin", "Northern Territory"],
    ["Canberra", "Australian Capital Territory"],
  ])("maps city %s -> %s", (city, state) => {
    expect(normalizeJurisdiction(city)).toBe(state);
  });
});

describe("normalizeJurisdiction — canonical names and abbreviations", () => {
  it("passes a canonical state name through unchanged", () => {
    expect(normalizeJurisdiction("South Australia")).toBe("South Australia");
  });

  it("maps abbreviations to full names", () => {
    expect(normalizeJurisdiction("NSW")).toBe("New South Wales");
    expect(normalizeJurisdiction("qld")).toBe("Queensland");
  });

  it("is case-insensitive", () => {
    expect(normalizeJurisdiction("aDeLaIdE")).toBe("South Australia");
    expect(normalizeJurisdiction("VICTORIA")).toBe("Victoria");
  });
});

describe("normalizeJurisdiction — substring detection", () => {
  it("finds a state inside a longer sentence", () => {
    expect(normalizeJurisdiction("I live in the Adelaide hills")).toBe("South Australia");
  });

  it("matches a standalone abbreviation as a word", () => {
    expect(normalizeJurisdiction("based in WA for work")).toBe("Western Australia");
  });

  it("does NOT match an abbreviation hidden inside another word", () => {
    // "want" contains the letters w-a but not the standalone token "wa";
    // the word-boundary guard prevents a false Western Australia match.
    expect(normalizeJurisdiction("I want a refund")).toBe(DEFAULT_JURISDICTION);
  });
});

describe("normalizeJurisdiction — fallbacks", () => {
  it.each([null, undefined, "", "   "])(
    "returns the default for empty-ish input (%p)",
    (value) => {
      expect(normalizeJurisdiction(value)).toBe(DEFAULT_JURISDICTION);
    },
  );

  it("returns the default for an unrecognised place", () => {
    expect(normalizeJurisdiction("London")).toBe(DEFAULT_JURISDICTION);
  });

  it("passes the default string through unchanged", () => {
    expect(normalizeJurisdiction(DEFAULT_JURISDICTION)).toBe(DEFAULT_JURISDICTION);
  });
});
