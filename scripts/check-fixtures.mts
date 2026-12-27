// Validates the shared ExecutionEngine contract, error classifier, timeline normalizer,
// and reusable trace fixtures across JavaScript and C#.
// Run from the repository root:  npm run test:fixtures
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { instrumentCode } from '../backend/tracer/instrumenter';
import { cloneTraceVariables } from '../backend/sandbox/runtime/cloneTraceVariables';
import {
  classifyExecutionError,
  computeExecutionMetadata,
  LANGUAGE_CAPABILITIES,
  normalizeTimeline,
} from '../backend/sandbox/runtime/executionEngine';
import { executeCSharp } from '../algoviz-extension/src/csharp/csharpExecutor';
import { assertFixtureTrace } from '../tests/trace-fixtures/schema';
import { JS_TRACE_FIXTURES } from '../tests/trace-fixtures/javascript/fixtures';
import { CSHARP_TRACE_FIXTURES } from '../tests/trace-fixtures/csharp/fixtures';
import type { ConsoleLog, Timeline, VariableMap, VisualizationEvent } from '../types';

// 1. Validate capabilities registry
{
  const langs = ['javascript', 'python', 'java', 'cpp', 'csharp'] as const;
  for (const lang of langs) {
    assert.ok(LANGUAGE_CAPABILITIES[lang], `missing capabilities for ${lang}`);
    assert.ok(LANGUAGE_CAPABILITIES[lang].environments.length > 0);
  }
  assert.equal(LANGUAGE_CAPABILITIES.csharp.isSandboxed, false, 'local C# must not claim sandboxing');
  assert.equal(LANGUAGE_CAPABILITIES.javascript.isSandboxed, true);
}

// 2. Validate all 8 standardized error categories + line extraction
{
  assert.equal(
    classifyExecutionError('No Main method or top-level statements found.').category,
    'language-detection',
  );
  assert.equal(
    classifyExecutionError('Instrumentation failed on line 3', 'instrument', 'a\nb\nc').category,
    'instrumentation',
  );
  const comp = classifyExecutionError('Broken.cs(5,17): error CS0029: Cannot convert type', undefined, '1\n2\n3\n4\n5');
  assert.equal(comp.category, 'compilation');
  assert.equal(comp.line, 5);
  assert.ok(comp.hint?.includes('5'));

  assert.equal(classifyExecutionError('Division by zero', 'runtime').category, 'runtime');
  assert.equal(classifyExecutionError('C# execution timed out after 10s.', 'timeout').category, 'timeout');
  assert.equal(classifyExecutionError('C# execution cancelled.').category, 'cancellation');
  assert.equal(classifyExecutionError('Malformed trace payload').category, 'trace-parsing');
  assert.equal(classifyExecutionError('Visualization error while drawing graph').category, 'visualization');
}

// 3. Validate timeline normalization & metadata computation
{
  const startMs = Date.now();
  const normalized = normalizeTimeline(
    [
      {
        line: 0,
        variables: null as unknown as VariableMap,
        callStack: [],
        consoleOutput: null as unknown as ConsoleLog[],
      },
      { line: 999, variables: { x: 1 }, callStack: ['main', 'helper'], consoleOutput: [] },
    ],
    10,
  );
  assert.equal(normalized[0].line, 1);
  assert.deepEqual(normalized[0].callStack, ['main']);
  assert.deepEqual(normalized[0].variables, {});
  assert.deepEqual(normalized[0].consoleOutput, []);
  assert.equal(normalized[1].line, 10);

  const meta = computeExecutionMetadata('javascript', normalized, 'a\nb\nc', startMs, 'test-engine');
  assert.equal(meta.stepCount, 2);
  assert.equal(meta.sourceLines, 3);
  assert.equal(meta.maxCallDepth, 2);
  assert.equal(meta.language, 'javascript');
}

// 4. Execute JavaScript fixtures through the real Acorn instrumenter
function runJsFixture(source: string): { timeline: Timeline; error?: string } {
  const timeline: Timeline = [];
  const currentLogs: ConsoleLog[] = [];
  let pendingEvents: VisualizationEvent[] = [];
  let logSnapshotIndex = 0;
  let stepCount = 0;
  const MAX_STEPS = 2000;

  const getNewLogs = (): ConsoleLog[] => {
    const delta = currentLogs.slice(logSnapshotIndex);
    logSnapshotIndex = currentLogs.length;
    return delta;
  };

  const tracer = {
    stack: ['main'],
    currentLine: 1,
    TDZ: Object.freeze({}),

    enter: (name: string) => {
      tracer.stack.push(name);
      pendingEvents.push({ type: 'call', line: tracer.currentLine, variable: name, after: tracer.stack.length });
    },

    exit: () => {
      if (tracer.stack.length > 1) {
        const name = tracer.stack.pop()!;
        pendingEvents.push({ type: 'return', line: tracer.currentLine, variable: name, after: tracer.stack.length });
      }
    },

    test: (line: number, expression: string, value: unknown) => {
      pendingEvents.push({ type: 'compare', line, expression, result: Boolean(value) });
      return value;
    },

    setLine: (line: number) => {
      tracer.currentLine = line;
    },

    step: (line: number, vars: VariableMap) => {
      if (stepCount++ > MAX_STEPS) {
        throw new Error('Execution limit exceeded.');
      }
      tracer.currentLine = line;
      for (const key of Object.keys(vars)) {
        if (vars[key] === tracer.TDZ) delete vars[key];
      }
      let safeVars: VariableMap;
      try {
        safeVars = structuredClone(vars);
      } catch {
        safeVars = cloneTraceVariables(vars) as VariableMap;
      }
      timeline.push({
        line,
        variables: safeVars,
        callStack: [...tracer.stack],
        consoleOutput: getNewLogs(),
        events: [...pendingEvents, { type: 'line', line }],
      });
      pendingEvents = [];
    },

    checkLoop: () => stepCount > MAX_STEPS,

    log: (...args: unknown[]) => {
      currentLogs.push({ type: 'log', message: args.map(String).join(' ') });
    },
  };

  const sandbox = {
    console: {
      log: (...args: unknown[]) => tracer.log(...args),
      warn: (...args: unknown[]) => currentLogs.push({ type: 'warn', message: args.map(String).join(' ') }),
      error: (...args: unknown[]) => currentLogs.push({ type: 'error', message: args.map(String).join(' ') }),
    },
    __tracer: tracer,
  };

  try {
    const instrumented = instrumentCode(source);
    vm.runInNewContext(instrumented, sandbox, { timeout: 3000 });
    const trailing = getNewLogs();
    if (trailing.length > 0 && timeline.length > 0) {
      timeline[timeline.length - 1].consoleOutput.push(...trailing);
    }
    return { timeline };
  } catch (err) {
    return { timeline, error: err instanceof Error ? err.message : String(err) };
  }
}

for (const fixture of JS_TRACE_FIXTURES) {
  const result = runJsFixture(fixture.source);
  assertFixtureTrace(fixture, result.timeline, result.error);
}

// 5. Execute C# fixtures when `dotnet` SDK is available
let hasDotnet = false;
try {
  execFileSync('dotnet', ['--version'], { stdio: 'ignore', timeout: 5000 });
  hasDotnet = true;
} catch {
  // dotnet SDK not available in this environment
}

if (hasDotnet) {
  for (const fixture of CSHARP_TRACE_FIXTURES) {
    const result = await executeCSharp(fixture.source, {
      fileName: fixture.fileName,
      stdin: fixture.stdin,
    });
    assertFixtureTrace(fixture, result.timeline, result.error);
  }
} else {
  console.log('Skipping C# trace fixtures (dotnet SDK not found).');
}

console.log(
  `Passed shared contract checks, ${JS_TRACE_FIXTURES.length} JS fixtures` +
    (hasDotnet ? `, and ${CSHARP_TRACE_FIXTURES.length} C# fixtures.` : '.'),
);
