/**
 * @jest-environment jsdom
 */
// ---------------------------------------------------------------------------
// __tests__/result-card.test.tsx
//
// Tests the presentational ResultCard component. The `@jest-environment jsdom`
// docblock above switches THIS file (only) to a browser-like DOM so we can
// render React and query the output. We verify the card surfaces every field
// and conditionally shows the escalation badge and clarifying question.
// ---------------------------------------------------------------------------

import { render, screen } from "@testing-library/react";

import ResultCard from "@/components/ResultCard";
import { makeResult } from "./fixtures";

describe("ResultCard", () => {
  it("renders the human-friendly category label", () => {
    render(<ResultCard result={makeResult({ category: "family_law" })} />);
    expect(screen.getByText("Family Law")).toBeInTheDocument();
  });

  it("renders the summary and suggested next step", () => {
    const result = makeResult({
      summary: "We understand your bond hasn't come back yet.",
      suggested_next_step: "We can help you ask for it back.",
    });
    render(<ResultCard result={result} />);
    expect(screen.getByText(result.summary)).toBeInTheDocument();
    expect(screen.getByText(result.suggested_next_step)).toBeInTheDocument();
  });

  it("shows the jurisdiction and detected state", () => {
    render(<ResultCard result={makeResult({ jurisdiction: "South Australia", detected_state: "Adelaide" })} />);
    // The meta line combines both, so match with a flexible matcher.
    expect(screen.getByText(/South Australia/)).toBeInTheDocument();
    expect(screen.getByText(/Adelaide/)).toBeInTheDocument();
  });

  it("shows the escalation badge only when escalation is recommended", () => {
    const { rerender } = render(
      <ResultCard result={makeResult({ escalate_to_professional: false })} />,
    );
    expect(screen.queryByText(/Speak to a professional/)).not.toBeInTheDocument();

    rerender(<ResultCard result={makeResult({ escalate_to_professional: true })} />);
    expect(screen.getByText(/Speak to a professional/)).toBeInTheDocument();
  });

  it("shows the clarifying question only when needs_clarification is true", () => {
    const withQuestion = makeResult({
      needs_clarification: true,
      clarifying_question: "Is this a property you rent or own?",
    });
    const { rerender } = render(<ResultCard result={withQuestion} />);
    expect(screen.getByText("Is this a property you rent or own?")).toBeInTheDocument();

    rerender(
      <ResultCard
        result={makeResult({ needs_clarification: false, clarifying_question: null })}
      />,
    );
    expect(screen.queryByText("Is this a property you rent or own?")).not.toBeInTheDocument();
  });

  it("renders the confidence percentage", () => {
    render(<ResultCard result={makeResult({ confidence: 0.91 })} />);
    expect(screen.getByText(/91%/)).toBeInTheDocument();
  });
});
