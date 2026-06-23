// ---------------------------------------------------------------------------
// __tests__/prompt.test.ts
//
// Tests the prompt builders (lib/prompt.ts). We can't (and shouldn't) test what
// Claude *does* with the prompt here — that's the live demo's job. What we CAN
// verify deterministically is that the prompt encodes every rule the brief
// requires: all four categories, the jurisdiction default, and the brand-voice
// banned-words list. If someone accidentally deletes a rule, these tests fail.
// ---------------------------------------------------------------------------

import { SYSTEM_PROMPT, BANNED_WORDS, buildUserContent } from "@/lib/prompt";
import { CATEGORIES, DEFAULT_JURISDICTION } from "@/lib/schema";

describe("SYSTEM_PROMPT", () => {
  it("names all four launch categories", () => {
    for (const category of CATEGORIES) {
      expect(SYSTEM_PROMPT).toContain(category);
    }
  });

  it("specifies the exact default-jurisdiction wording", () => {
    expect(SYSTEM_PROMPT).toContain(DEFAULT_JURISDICTION);
  });

  it("forbids every combative/banned word", () => {
    for (const word of BANNED_WORDS) {
      expect(SYSTEM_PROMPT).toContain(word);
    }
  });

  it("includes brand-voice guidance (warm, plain-language, on the user's side)", () => {
    expect(SYSTEM_PROMPT.toLowerCase()).toContain("plain language");
    expect(SYSTEM_PROMPT.toLowerCase()).toContain("voice");
  });

  it("explains how to infer a state from a city", () => {
    // The Adelaide -> South Australia hint is the canonical example from Test 1.
    expect(SYSTEM_PROMPT).toContain("Adelaide");
  });
});

describe("buildUserContent", () => {
  it("embeds the user's situation verbatim", () => {
    const situation = "My landlord won't return my bond.";
    expect(buildUserContent(situation)).toContain(situation);
  });

  it("trims surrounding whitespace from the input", () => {
    const content = buildUserContent("   spaced out   ");
    expect(content).toContain('"spaced out"');
    expect(content).not.toContain("   spaced out   ");
  });
});
