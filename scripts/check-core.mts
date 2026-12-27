// Unit checks for core pure utilities (no browser or remote compiler required).
// Run from the repository root:  npx tsx scripts/check-core.mts
import assert from 'node:assert/strict';
import { processTimelineDiffEngine } from '../frontend/utils/timelineStateEngine';
import { parseCppTraceOutput } from '../backend/sandbox/runtime/parseCppTrace';
import { analyzeComplexity } from '../backend/analysis/complexity';
import { inputLine } from '../frontend/utils/programInput';
import { diffExecutionSteps, extractStackAndHeap } from '../frontend/utils/stateInspection';
import {
  buildTraceExportPayload,
  compareMetricRuns,
  computeObservedMetrics,
} from '../frontend/utils/executionMetrics';
import type { Timeline } from '../types';

// 1. Timeline structural-sharing statistics (regression test for BUG-01)
{
  const raw: Timeline = [
    { line: 1, variables: { arr: [1, 2, 3], i: 0 }, callStack: ['main'], consoleOutput: [] },
    { line: 2, variables: { arr: [1, 2, 3], i: 1 }, callStack: ['main'], consoleOutput: [] },
    { line: 3, variables: { arr: [1, 2, 3], i: 2 }, callStack: ['main'], consoleOutput: [] },
  ];
  const result = processTimelineDiffEngine(raw);
  assert.equal(result.steps.length, 3);
  assert.strictEqual(
    result.steps[1].variables.arr,
    result.steps[0].variables.arr,
    'identical arrays should reuse the previous reference',
  );
  // 2 of 3 steps reused `arr` => 67%
  assert.equal(result.memorySavingsPercent, 67);
}

// 2. Swap detection across two consecutive array writes
{
  const raw: Timeline = [
    { line: 1, variables: { a: [5, 1] }, callStack: ['main'], consoleOutput: [] },
    { line: 2, variables: { a: [1, 1] }, callStack: ['main'], consoleOutput: [] },
    { line: 3, variables: { a: [1, 5] }, callStack: ['main'], consoleOutput: [] },
  ];
  const result = processTimelineDiffEngine(raw);
  assert.ok(
    result.steps[2].events?.some(
      (e) => e.type === 'swap' && e.variable === 'a' && e.indices?.join(',') === '0,1',
    ),
    'temporary-variable swap should emit a swap event',
  );
}

// 3. C++ trace output parser
{
  const stdout = [
    'hello before',
    '__TRACE__{"line":4,"variables":{"x":1},"callStack":["main"],"events":[]}__TRACE__',
    '__TRACE__{not-json}__TRACE__',
    'middle',
    '__TRACE__{"line":5,"variables":{"x":2}}__TRACE__',
    'trailing line',
  ].join('\n');
  const origWarn = console.warn;
  let warnings = 0;
  console.warn = () => {
    warnings++;
  };
  try {
    const timeline = parseCppTraceOutput(stdout, 'Test');
    assert.equal(warnings, 1, 'malformed trace block should warn once');
    assert.equal(timeline.length, 2);
    assert.deepEqual(
      timeline[0].consoleOutput.map((l) => l.message),
      ['hello before'],
    );
    assert.deepEqual(timeline[1].callStack, ['main']);
    assert.deepEqual(
      timeline[1].consoleOutput.map((l) => l.message),
      ['middle', 'trailing line'],
    );
  } finally {
    console.warn = origWarn;
  }
}

// 4. Complexity analysis (JS AST)
{
  const bubble = `
    function sort(arr) {
      for (let i = 0; i < arr.length; i++) {
        for (let j = 0; j < arr.length - i - 1; j++) {
          if (arr[j] > arr[j + 1]) {
            const t = arr[j]; arr[j] = arr[j + 1]; arr[j + 1] = t;
          }
        }
      }
    }
  `;
  const analysis = analyzeComplexity(bubble, [
    { line: 3, variables: { arr: [3, 1, 2] }, callStack: ['sort'], consoleOutput: [] },
  ]);
  assert.equal(analysis.estimate.notation, 'O(n^2)');
  assert.equal(analysis.maxLoopDepth, 2);

  const fib = `
    function fib(n) {
      if (n <= 1) return n;
      return fib(n - 1) + fib(n - 2);
    }
  `;
  const fibAnalysis = analyzeComplexity(fib, [
    { line: 4, variables: { n: 3 }, callStack: ['main', 'fib', 'fib'], consoleOutput: [] },
  ]);
  assert.equal(fibAnalysis.estimate.notation, 'O(2^n)');
  assert.equal(fibAnalysis.hasBranchingRecursion, true);
}

// 5. Input detection ignores comments and strings
{
  assert.equal(inputLine('// prompt("ignored")\nconst x = 1;', 'javascript'), 0);
  assert.equal(inputLine('const x = prompt("name");', 'javascript'), 1);
  assert.equal(inputLine('# input()\nx = 1', 'python'), 0);
  assert.equal(inputLine('x = 1\ny = input()', 'python'), 2);
  assert.equal(inputLine('/* cin >> x; */\nint main() { return 0; }', 'c++'), 0);
  assert.equal(inputLine('int main() {\n  int n;\n  cin >> n;\n}', 'c++'), 3);
  assert.equal(inputLine('// System.in\nclass Main {}', 'java'), 0);
  assert.equal(inputLine('class Main { Scanner sc = new Scanner(System.in); }', 'java'), 1);
}

// 6. Stack & Heap extraction (shared __addr identity)
{
  const sharedNode = { __addr: 101, val: 42 };
  const snap = extractStackAndHeap({
    line: 5,
    callStack: ['Main', 'Helper'],
    variables: { count: 3, a: sharedNode, b: { __addr: 101, val: 42 }, arr: [1, 2] },
    consoleOutput: [],
  });
  assert.equal(snap.depth, 2);
  assert.equal(snap.bindings.find((b) => b.name === 'count')?.kind, 'value');
  assert.equal(snap.bindings.find((b) => b.name === 'a')?.heapId, '@101');
  assert.equal(snap.bindings.find((b) => b.name === 'b')?.heapId, '@101');
  assert.equal(snap.sharedCount, 1);
  assert.equal(snap.heap.find((h) => h.id === '@101')?.referencedBy.length, 2);
}

// 7. Before/After state comparison
{
  const diff = diffExecutionSteps(
    { line: 2, callStack: ['main'], variables: { arr: [1, 2, 3], removed: 1, ptr: { __addr: 1, v: 5 } }, consoleOutput: [] },
    { line: 4, callStack: ['main'], variables: { arr: [1, 9, 3], added: 'hi', ptr: { __addr: 2, v: 5 } }, consoleOutput: [] },
  );
  assert.equal(diff.fromLine, 2);
  assert.equal(diff.toLine, 4);
  assert.equal(diff.addedCount, 1);
  assert.equal(diff.removedCount, 1);
  assert.equal(diff.modifiedCount, 2);
  assert.deepEqual(diff.entries.find((e) => e.name === 'arr')?.details, [
    { key: '[1]', status: 'modified', before: '2', after: '9' },
  ]);
  assert.equal(diff.entries.find((e) => e.name === 'ptr')?.refChanged, true);
}

// 8. Observed execution metrics, run comparison, and JSON export payload
{
  const trace: Timeline = [
    {
      line: 1,
      callStack: ['main'],
      variables: { a: 1 },
      consoleOutput: [{ type: 'log', message: 'start' }],
      events: [
        { type: 'compare', line: 1, expression: 'a < 2', result: true },
        { type: 'array-write', line: 1, variable: 'arr', index: 0, after: 2 },
      ],
    },
    {
      line: 2,
      callStack: ['main', 'helper'],
      variables: { a: 2 },
      consoleOutput: [],
      events: [
        { type: 'call', line: 2, variable: 'helper' },
        { type: 'swap', line: 2, variable: 'arr', indices: [0, 1] },
        { type: 'return', line: 2, variable: 'helper' },
      ],
    },
  ];
  const metrics = computeObservedMetrics(trace);
  assert.equal(metrics.totalSteps, 2);
  assert.equal(metrics.comparisons, 1);
  assert.equal(metrics.writes, 1);
  assert.equal(metrics.swaps, 1);
  assert.equal(metrics.calls, 1);
  assert.equal(metrics.returns, 1);
  assert.equal(metrics.outputLines, 1);
  assert.equal(metrics.uniqueLines, 2);
  assert.equal(metrics.peakStackDepth, 2);

  const deltas = compareMetricRuns(metrics, { ...metrics, swaps: 4 });
  assert.equal(deltas.find((d) => d.key === 'swaps')?.diff, 3);

  const exported = buildTraceExportPayload({
    timeline: trace,
    fromIndex: 1,
    toIndex: 1,
    bookmarks: [
      { id: 'b0', stepIndex: 0, line: 1, note: 'before range', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'b1', stepIndex: 1, line: 2, note: 'in range', createdAt: '2026-01-01T00:00:00Z' },
    ],
  });
  assert.equal(exported.schemaVersion, 1);
  assert.equal(exported.timeline.length, 1);
  assert.equal(exported.bookmarks.length, 1);
  assert.equal(exported.metrics.swaps, 1);
}

console.log('Passed all core utility checks.');
