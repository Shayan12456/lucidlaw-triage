// ---------------------------------------------------------------------------
// components/TestCaseButtons.tsx
//
// Renders one clickable "chip" per required test case. Clicking a chip hands its
// input text back to the parent via the `onPick` callback, which then runs the
// triage. This is how a reviewer can exercise all five brief test cases with a
// single click each — exactly what the brief asks for ("handle all five test
// cases visibly in the UI").
//
// Presentational + callback only: no state of its own.
// ---------------------------------------------------------------------------

import { TEST_CASES } from "@/lib/testCases";

interface TestCaseButtonsProps {
  // Called with the chosen test-case input when a chip is clicked.
  onPick: (input: string) => void;
  // Disable the chips while a request is in flight.
  disabled?: boolean;
}

export default function TestCaseButtons({ onPick, disabled = false }: TestCaseButtonsProps) {
  return (
    <div className="testcases">
      <h2>Try the five test cases</h2>
      <div className="chip-row">
        {/* Map each required test case to a button. The `title` attribute shows
            the explanatory note on hover. */}
        {TEST_CASES.map((tc) => (
          <button
            key={tc.label}
            type="button"
            className="chip"
            title={tc.note}
            disabled={disabled}
            onClick={() => onPick(tc.input)}
          >
            {tc.label}
          </button>
        ))}
      </div>
    </div>
  );
}
