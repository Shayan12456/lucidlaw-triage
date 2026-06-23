// ---------------------------------------------------------------------------
// components/ResultCard.tsx
//
// A PURELY PRESENTATIONAL component: given a validated TriageResult, render it
// in a friendly, readable card. It has no state, no data-fetching, no side
// effects — it just maps data to markup. That purity is what makes it trivial to
// unit-test (see __tests__/result-card.test.tsx).
// ---------------------------------------------------------------------------

import { CATEGORY_LABELS, type TriageResult } from "@/lib/schema";

// The props this component accepts. Strong typing here means a caller can't
// forget a field or pass the wrong shape — the compiler enforces the contract.
interface ResultCardProps {
  result: TriageResult;
}

export default function ResultCard({ result }: ResultCardProps) {
  // Turn the snake_case category into the human-friendly label for display.
  const categoryLabel = CATEGORY_LABELS[result.category];

  // Confidence is 0–1; show it as a whole percentage for humans.
  const confidencePct = Math.round(result.confidence * 100);

  return (
    <section className="panel result" aria-label="Triage result">
      {/* Header: the category, plus urgency and escalation badges. */}
      <div className="result-head">
        <h2 className="category">{categoryLabel}</h2>
        <div className="badges">
          {/* Urgency badge — colour comes from the urgency-{level} CSS class. */}
          <span className={`badge urgency-${result.urgency}`}>{result.urgency} urgency</span>
          {/* Escalation badge only appears when escalation is recommended. */}
          {result.escalate_to_professional && (
            <span className="badge escalate">Speak to a professional</span>
          )}
        </div>
      </div>

      {/* Jurisdiction line. We show the detected signal in brackets when present
          so it's transparent *why* this jurisdiction was chosen. */}
      <p className="meta">
        {result.jurisdiction}
        {result.detected_state ? ` · detected: ${result.detected_state}` : ""}
      </p>

      {/* Confidence as a labelled progress bar. */}
      <div className="confidence">
        <div className="section-label">Confidence — {confidencePct}%</div>
        <div className="confidence-track" aria-hidden="true">
          <div className="confidence-fill" style={{ width: `${confidencePct}%` }} />
        </div>
      </div>

      {/* The plain-language summary — LucidLaw's supportive voice. */}
      <div className="section-label">What we understand</div>
      <p className="section-body">{result.summary}</p>

      {/* The single concrete next step. */}
      <div className="section-label">Suggested next step</div>
      <p className="section-body">{result.suggested_next_step}</p>

      {/* When the situation is ambiguous, show the gentle clarifying question. */}
      {result.needs_clarification && result.clarifying_question && (
        <div className="clarify">
          <div className="section-label">One quick question</div>
          <p className="section-body">{result.clarifying_question}</p>
        </div>
      )}
    </section>
  );
}
