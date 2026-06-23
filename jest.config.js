/**
 * Jest configuration, built through Next.js's official `next/jest` helper.
 *
 * Why `next/jest`?  It wires up Next's SWC compiler so our tests can import
 * TypeScript and JSX/TSX with zero extra Babel/ts-jest setup, and it loads the
 * same path aliases (`@/...`) and `.env` files the app uses.
 *
 * Test environment: we default to "node" because most of our tests exercise
 * pure functions and the API route (which relies on Node's built-in
 * `Request`/`Response` Web APIs). The single React component test opts into a
 * browser-like DOM with a `@jest-environment jsdom` docblock at the top of that
 * file, so we don't pay the jsdom cost for every test.
 */
const nextJest = require("next/jest");

// Point the helper at the project root so it can find next.config + .env files.
const createJestConfig = nextJest({ dir: "./" });

/** @type {import('jest').Config} */
const customJestConfig = {
  testEnvironment: "node",
  // Runs after the test framework is set up — registers jest-dom matchers
  // (e.g. `toBeInTheDocument()`) used by the component test.
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  // Only treat files under __tests__ as test suites.
  testMatch: ["<rootDir>/__tests__/**/*.test.{ts,tsx}"],
  // Resolve the `@/...` path alias (also used inside jest.mock(), which needs
  // the mapper explicitly). Mirrors the `paths` entry in tsconfig.json.
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
};

module.exports = createJestConfig(customJestConfig);
