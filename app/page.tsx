"use client"; // This is an interactive component (state + events) -> Client Component.

// ---------------------------------------------------------------------------
// app/page.tsx
//
// The single-page UI. It is intentionally simple ("function over form"): a text
// box, a submit button, five one-click test-case chips, and a result card. It
// talks to our own /api/triage endpoint (which keeps the Claude key server-side)
// and renders whatever structured JSON comes back, including a raw-JSON view so
// the underlying contract is visible.
// ---------------------------------------------------------------------------

import { useState } from "react";

import ResultCard from "@/components/ResultCard";
import TestCaseButtons from "@/components/TestCaseButtons";
import type { TriageResult } from "@/lib/schema";

export default function HomePage() {
  // --- Local UI state -------------------------------------------------------
  // The text the user is editing.
  const [input, setInput] = useState("");
  // Whether a request is currently in flight (to show a spinner + disable UI).
  const [loading, setLoading] = useState(false);
  // The most recent error message, if any.
  const [error, setError] = useState<string | null>(null);
  // The most recent successful result, if any.
  const [result, setResult] = useState<TriageResult | null>(null);

  /**
   * Send a situation to the triage API and update state with the outcome.
   *
   * @param situation - The text to classify.
   */
  async function runTriage(situation: string) {
    const trimmed = situation.trim();
    // Friendly client-side guard — no point calling the server with nothing.
    if (trimmed.length === 0) {
      setError("Please describe your situation first.");
      return;
    }

    // Enter the loading state and clear any previous result/error.
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // Call our own backend route. The API key never touches the browser.
      const response = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: trimmed }),
      });

      // The route always returns JSON — either the result or an { error }.
      const data = await response.json();

      if (!response.ok) {
        // Surface the server's friendly error message.
        setError(typeof data?.error === "string" ? data.error : "Something went wrong.");
        return;
      }

      // Success — store the structured result for rendering.
      setResult(data as TriageResult);
    } catch {
      // Network-level failure (offline, server down, etc.).
      setError("Couldn't reach the triage service. Please check your connection and try again.");
    } finally {
      // Always leave the loading state, success or failure.
      setLoading(false);
    }
  }

  // When the user clicks a test-case chip: drop its text into the box AND run it.
  function handlePickTestCase(situation: string) {
    setInput(situation);
    void runTriage(situation);
  }

  // When the user submits the form (button or Enter in the textarea is handled
  // via the form's onSubmit).
  function handleSubmit(event: React.FormEvent) {
    event.preventDefault(); // Don't do a full page reload.
    void runTriage(input);
  }

  return (
    <main className="page">
      {/* Brand header */}
      <header className="header">
        <h1 className="wordmark">
          <span className="spark">✦</span>LucidLaw
        </h1>
        <p className="tagline">Your law. Made easy.</p>
      </header>

      {/* Input panel */}
      <form className="panel" onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="situation">
          Describe your situation in your own words
        </label>
        <textarea
          id="situation"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. My landlord is refusing to return my bond even though I left the place clean…"
          disabled={loading}
        />
        <div className="row">
          <button type="submit" className="primary" disabled={loading}>
            {loading ? "Looking into it…" : "Get guidance"}
          </button>
        </div>

        {/* One-click demo of the five required test cases */}
        <TestCaseButtons onPick={handlePickTestCase} disabled={loading} />
      </form>

      {/* Loading / error notices */}
      {loading && <p className="notice loading">Reading your situation and finding the clearest path…</p>}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}

      {/* The structured result + a raw-JSON view to show the contract */}
      {result && (
        <>
          <ResultCard result={result} />
          <details className="raw">
            <summary>View the raw JSON response</summary>
            <pre className="json">{JSON.stringify(result, null, 2)}</pre>
          </details>
        </>
      )}

      <p className="footer">
        LucidLaw triage prototype · powered by Claude · general information only, not legal advice.
      </p>
    </main>
  );
}
