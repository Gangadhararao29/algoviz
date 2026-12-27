import type { TraceFixtureExpectation } from '../schema';

/**
 * Language-neutral expectations shared across multiple language engines.
 * Each language directory supplies its own idiomatic source implementing these contracts.
 */
export const COMMON_EXPECTATIONS = {
  bubbleSort: {
    minSteps: 5,
    expectedConsoleLines: ['1,2,3,5,8'],
    expectedFinalVars: { nums: [1, 2, 3, 5, 8] },
  } satisfies TraceFixtureExpectation,

  fibonacci: {
    minSteps: 5,
    expectedConsoleLines: ['5'],
    expectedFinalVars: { ans: 5 },
    expectedMinCallDepth: 3,
  } satisfies TraceFixtureExpectation,

  objectReferences: {
    minSteps: 2,
    expectedConsoleLines: ['42'],
  } satisfies TraceFixtureExpectation,
};
