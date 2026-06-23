// ---------------------------------------------------------------------------
// __tests__/route.test.ts
//
// Tests the HTTP route handler (app/api/triage/route.ts) in isolation, by
// mocking the lib layer. We're checking ONLY the route's responsibilities:
// body validation, status codes, and error-kind -> HTTP-status mapping. The
// classification logic itself is tested in triage.test.ts.
// ---------------------------------------------------------------------------

import { makeResult } from "./fixtures";

// Mock the Claude client factory so the route never needs a real API key.
jest.mock("@/lib/claude", () => ({
  createClaudeClient: jest.fn(() => ({})),
  TRIAGE_MODEL: "claude-sonnet-4-6",
}));

// Mock the triage lib but KEEP the real TriageError class (via requireActual),
// so the route's `instanceof TriageError` check still works.
jest.mock("@/lib/triage", () => {
  const actual = jest.requireActual("@/lib/triage");
  return {
    ...actual,
    classifySituation: jest.fn(),
    claudeTriageModel: jest.fn(() => ({ classify: jest.fn() })),
  };
});

// Import AFTER the mocks are declared. These now resolve to the mocked versions.
import { POST } from "@/app/api/triage/route";
import { classifySituation, TriageError } from "@/lib/triage";

// Convenience to build a POST Request with a JSON string body.
function postRequest(body: string): Request {
  return new Request("http://localhost/api/triage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

// Typed handle to the mocked classifier so we can set its behaviour per test.
const mockClassify = classifySituation as jest.MockedFunction<typeof classifySituation>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("POST /api/triage", () => {
  it("returns 200 and the structured result for a valid request", async () => {
    const expected = makeResult();
    mockClassify.mockResolvedValue(expected);

    const res = await POST(postRequest(JSON.stringify({ input: "My landlord won't return my bond." })));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json).toMatchObject({ category: "tenancy_and_housing", jurisdiction: "South Australia" });
  });

  it("returns 400 when the body is not valid JSON", async () => {
    const res = await POST(postRequest("{ this is not json"));
    expect(res.status).toBe(400);
    expect(mockClassify).not.toHaveBeenCalled();
  });

  it("returns 400 when 'input' is missing", async () => {
    const res = await POST(postRequest(JSON.stringify({ notInput: "x" })));
    expect(res.status).toBe(400);
    expect(mockClassify).not.toHaveBeenCalled();
  });

  it("returns 400 when 'input' is empty/whitespace", async () => {
    const res = await POST(postRequest(JSON.stringify({ input: "   " })));
    expect(res.status).toBe(400);
    expect(mockClassify).not.toHaveBeenCalled();
  });

  it("maps a TriageError('upstream') to 502", async () => {
    mockClassify.mockRejectedValue(new TriageError("upstream", "Claude unreachable"));
    const res = await POST(postRequest(JSON.stringify({ input: "valid situation text" })));
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.kind).toBe("upstream");
  });

  it("maps a TriageError('rate_limit') to 429", async () => {
    mockClassify.mockRejectedValue(new TriageError("rate_limit", "slow down"));
    const res = await POST(postRequest(JSON.stringify({ input: "valid situation text" })));
    expect(res.status).toBe(429);
  });

  it("maps a TriageError('overloaded') to 503", async () => {
    mockClassify.mockRejectedValue(new TriageError("overloaded", "busy"));
    const res = await POST(postRequest(JSON.stringify({ input: "valid situation text" })));
    expect(res.status).toBe(503);
  });
});
