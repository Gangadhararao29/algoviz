import assert from 'node:assert/strict';
import type { Timeline } from '../../types';
import { normalizeTimeline, type SupportedLanguage } from '../../backend/sandbox/runtime/executionEngine';

export interface TraceFixtureExpectation {
  minSteps: number;
  expectedConsoleLines?: string[];
  expectedFinalVars?: Record<string, unknown>;
  expectedCallStackIncludes?: string;
  expectedMinCallDepth?: number;
  /** Variable paths (e.g. `['o.child', 'alias']`) expected to share identical `__addr` identity. */
  expectedSharedRefPaths?: [string, string];
  expectedErrorSubstring?: string;
}

export interface TraceFixture extends TraceFixtureExpectation {
  id: string;
  language: SupportedLanguage;
  fileName: string;
  source: string;
  stdin?: string;
}

function getByPath(obj: Record<string, unknown>, path: string): any {
  return path.split('.').reduce<any>((acc, key) => (acc != null ? acc[key] : undefined), obj);
}

export function assertFixtureTrace(
  fixture: TraceFixture,
  rawTimeline: Timeline,
  error?: string,
): void {
  if (fixture.expectedErrorSubstring) {
    assert.ok(error, `[${fixture.id}] expected error matching ${fixture.expectedErrorSubstring}`);
    assert.ok(
      error.includes(fixture.expectedErrorSubstring),
      `[${fixture.id}] expected error containing "${fixture.expectedErrorSubstring}", got "${error}"`,
    );
    return;
  }

  assert.equal(error, undefined, `[${fixture.id}] unexpected error: ${error}`);
  const lineCount = fixture.source.split(/\r?\n/).length;
  const timeline = normalizeTimeline(rawTimeline, lineCount);

  assert.ok(
    timeline.length >= fixture.minSteps,
    `[${fixture.id}] expected at least ${fixture.minSteps} steps, got ${timeline.length}`,
  );
  assert.ok(
    rawTimeline.every((s) => s.line >= 1 && s.line <= lineCount),
    `[${fixture.id}] all traced lines must map within [1, ${lineCount}]`,
  );

  if (fixture.expectedConsoleLines) {
    const actualConsole = timeline.flatMap((s) => s.consoleOutput.map((l) => l.message));
    assert.deepEqual(actualConsole, fixture.expectedConsoleLines, `[${fixture.id}] console output mismatch`);
  }

  const lastVars = timeline.at(-1)?.variables ?? {};
  if (fixture.expectedFinalVars) {
    for (const [key, expected] of Object.entries(fixture.expectedFinalVars)) {
      assert.deepEqual(lastVars[key], expected, `[${fixture.id}] final variable "${key}" mismatch`);
    }
  }

  if (fixture.expectedCallStackIncludes) {
    assert.ok(
      timeline.some((s) => s.callStack.includes(fixture.expectedCallStackIncludes!)),
      `[${fixture.id}] expected callStack to include "${fixture.expectedCallStackIncludes}"`,
    );
  }

  if (fixture.expectedMinCallDepth !== undefined) {
    const peak = timeline.reduce((m, s) => Math.max(m, s.callStack.length), 0);
    assert.ok(
      peak >= fixture.expectedMinCallDepth,
      `[${fixture.id}] expected peak callStack depth >= ${fixture.expectedMinCallDepth}, got ${peak}`,
    );
  }

  if (fixture.expectedSharedRefPaths) {
    const [p1, p2] = fixture.expectedSharedRefPaths;
    const a = getByPath(lastVars, p1);
    const b = getByPath(lastVars, p2);
    assert.equal(typeof a?.__addr, 'number', `[${fixture.id}] expected numeric __addr on ${p1}`);
    assert.equal(typeof b?.__addr, 'number', `[${fixture.id}] expected numeric __addr on ${p2}`);
    assert.equal(a.__addr, b.__addr, `[${fixture.id}] expected ${p1} and ${p2} to share object identity`);
  }
}
