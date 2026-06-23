# ✦ LucidLaw — AI Triage Prototype

> _"Your law. Made easy."_

A working prototype of the classification engine at the heart of LucidLaw's
consumer platform. A person describes a legal situation in plain language; the
prototype classifies it into one of four categories, detects the Australian
jurisdiction, and returns a structured, plain-language, brand-aligned JSON
response — powered by the Claude API.

- **Live demo:** _<TODO: paste deployed Vercel URL here after deploy>_
- **Repo:** _<TODO: paste public GitHub URL here>_

---

## What I built and why

The brief asks for the *seed* of LucidLaw's triage engine: real, working, and
deployed. I built it as a single **Next.js (TypeScript) app on Vercel** so the
whole thing — the React UI and the server-side Claude call — lives in one
codebase with one deploy, and the API key never leaves the server.

The design centres on one idea: **the JSON contract is sacred, so make it
impossible to break.** I use Claude's *structured outputs* feature — the response
is constrained to a schema (defined once, in Zod), and the SDK returns it
already parsed and validated. There's no fragile "parse the model's text and
hope it's JSON" step.

Everything else is built so the *logic* can be tested without ever calling the
network (see [Testing](#testing)).

---

## Architecture (every dimension)

```
Browser (app/page.tsx)
   │  POST /api/triage  { input: "..." }
   ▼
API route (app/api/triage/route.ts)      ← thin HTTP layer: validate, map errors
   │  classifySituation(input, model)
   ▼
Orchestration (lib/triage.ts)            ← build prompt → ask model → validate/normalise
   │  model.classify(system, user)
   ▼
Claude adapter (claudeTriageModel)       ← real Claude API call, structured output
   │  client.messages.parse({ output_config: { format: zodOutputFormat(schema) }})
   ▼
Claude (claude-sonnet-4-6)               ← returns JSON matching the schema
```

| File | Responsibility |
|---|---|
| `lib/schema.ts` | **The contract.** Zod schema + TS type for the triage result. Single source of truth for the output shape. |
| `lib/prompt.ts` | **The intelligence.** System prompt: categories, jurisdiction rules, urgency/escalation rubrics, and LucidLaw's brand voice (incl. banned-word list). |
| `lib/jurisdiction.ts` | Pure normaliser: maps cities/abbreviations to a canonical Australian state, or the default. |
| `lib/triage.ts` | Orchestration + validation. Exposes an **injectable `TriageModel`** so the logic is testable with a fake. |
| `lib/claude.ts` | Anthropic client factory; fails fast if the API key is missing. |
| `app/api/triage/route.ts` | Thin HTTP handler: body validation + error-kind → HTTP-status mapping. |
| `app/page.tsx`, `components/` | Simple, accessible UI: textarea, five one-click test cases, result card, raw-JSON view. |
| `__tests__/` | Full Jest suite (75 tests) — pure logic, schema, prompt rules, route, and component. |

**Why TypeScript everywhere:** the schema is declared once and produces both the
runtime validator *and* the compile-time type. Add a field and the compiler
flags every place that needs updating — the contract can't silently drift. The
injectable-model interface gives the same guarantee to tests: a fake must match
the real shape exactly.

---

## Key decisions

1. **Model — `claude-sonnet-4-6`.** Satisfies the brief's "claude-sonnet-4-5 or
   later". It's fast and cost-effective (right for a high-volume triage step) and
   supports structured outputs. The model ID lives in one place (`lib/claude.ts`).

2. **Structured outputs over prompt-and-parse.** The response is schema-constrained
   and SDK-validated, so malformed JSON essentially can't reach the user. We
   re-validate downstream anyway (defence in depth) and clamp `confidence` into
   `[0,1]` ourselves (the wire schema can't express numeric ranges).

3. **Ambiguity is handled honestly (Test 5).** The brief requires the classifier
   to always return one of the four categories. For the deliberately-ambiguous
   driveway case, we still commit to the best-fit category
   (`tenancy_and_housing`, which covers "neighbour issues") **but** lower the
   confidence, set `needs_clarification: true`, and ask one gentle
   `clarifying_question`. The prototype doesn't pretend to be certain — it stays
   helpful and honest.

4. **Brand voice is enforced in the prompt** — warm, plain-language,
   resolution-first, with an explicit banned-word list (`dispute`, `claim`,
   `litigation`, `opposing party`, …). One honest flag: the brief's *own* example
   output uses the phrase "bond **claim**", which its DON'T list bans. I followed
   the stated *principle* (avoid combative words — e.g. "ask for your bond back")
   and would confirm the intended wording with the team.

5. **Thin route, testable core.** All logic lives in `lib/` behind an injectable
   model seam, so 75 tests run in well under a second with zero network calls.

---

## The five required test cases

> _<TODO: paste the actual live JSON output for each case here after running
> them against the deployed URL. Placeholders below show the expected shape.>_

**Test 1** — _"My landlord in Adelaide is refusing to return my bond even though I left the place clean. It's been 6 weeks."_
```json
{ "category": "tenancy_and_housing", "jurisdiction": "South Australia", "confidence": 0.95, "urgency": "medium", "summary": "...", "suggested_next_step": "...", "escalate_to_professional": false, "needs_clarification": false, "clarifying_question": null, "detected_state": "Adelaide" }
```

**Test 2** — _"I was made redundant last week with no notice and they haven't paid out my leave. I've worked there for four years."_  → `employment`, default jurisdiction.

**Test 3** — _"I bought a laptop three months ago and the screen has completely failed. The store is refusing to refund or replace it."_  → `consumer_rights`, default jurisdiction.

**Test 4** — _"My partner and I are separating. We have two kids and we can't agree on where they'll live."_  → `family_law`, `escalate_to_professional: true`.

**Test 5** — _"Someone keeps parking in my driveway and I can't get them to stop."_  → best-fit category with **low confidence + `needs_clarification: true`** and a clarifying question.

All five are one-click buttons in the UI.

---

## Setup & running locally

**Prerequisites:** Node 18+ and your own Claude API key.

```bash
# 1. Install dependencies
npm install

# 2. Add your Claude API key
cp .env.local.example .env.local
#   then edit .env.local and paste your key into ANTHROPIC_API_KEY

# 3. Run the dev server
npm run dev
#   open http://localhost:3000 and click the five test-case buttons
```

Get a key at <https://console.anthropic.com/> → Settings → API Keys.

## Testing

```bash
npm test        # run the full Jest suite (75 tests, no network calls)
npm run typecheck   # strict TypeScript check
npm run build       # production build
```

The tests inject a **fake model**, so they're deterministic and never spend
tokens. The live behaviour is demonstrated on the deployed URL.

---

## What the prototype does well

- Guarantees a valid, schema-shaped JSON response for every input.
- Classifies the four launch categories and infers jurisdiction from cities, not
  just explicit state names (Adelaide → South Australia).
- Handles the ambiguous case gracefully and honestly, rather than breaking.
- Keeps the API key server-side and maps failures to clear HTTP statuses.
- Is thoroughly tested and fully typed.

## What it doesn't do yet

- No accounts, history, persistence, or the "warm handoff to a professional"
  beyond a boolean flag.
- `confidence` is the model's self-assessment, not a calibrated probability.
- Jurisdiction detection covers Australian states/cities only (the brief's launch
  market); UK/USA expansion isn't modelled.
- No rate-limiting, auth, or abuse protection on the endpoint.

## If I were building this for production, the first three things I'd add

1. **An evaluation harness + golden dataset.** A labelled set of real-world
   descriptions with expected categories/jurisdictions/urgency, run on every
   prompt change, so we can measure accuracy and catch regressions instead of
   eyeballing five cases. This is the single highest-leverage investment for a
   classifier.
2. **A safety & scope layer.** Detect out-of-scope or crisis inputs (domestic
   violence, criminal matters, self-harm, urgent safety) and route them to the
   right resources immediately — plus prompt-injection hardening on free-text
   input. A legal-help product must fail safe.
3. **The warm handoff, for real.** Turn `escalate_to_professional` into an actual
   pathway: capture structured intake, match to a verified professional by
   category + jurisdiction, and hand over a pre-briefed summary — the
   professional-side value the platform promises.

## Known edge cases & limitations

- The brand-voice vs. example "claim" inconsistency noted above.
- Self-reported confidence can be over- or under-stated; production needs
  calibration.
- Very long inputs are rejected at 2000 characters (cost/abuse guard).
- The model could occasionally misjudge urgency or escalation on borderline
  inputs — the eval harness above is how we'd measure and tighten that.

---

_Prototype for the LucidLaw technical co-founder assessment. General information
only — not legal advice._
