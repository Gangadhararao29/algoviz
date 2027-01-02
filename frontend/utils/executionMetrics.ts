import type { ComplexityAnalysis, Timeline } from '../../types';

/**
 * Actual measurements counted directly from a recorded execution trace.
 * Kept strictly separate from theoretical Big-O estimates.
 */
export interface ObservedExecutionMetrics {
  totalSteps: number;
  comparisons: number;
  writes: number;
  swaps: number;
  calls: number;
  returns: number;
  outputLines: number;
  uniqueLines: number;
  peakStackDepth: number;
}

export interface TimelineBookmark {
  id: string;
  stepIndex: number;
  line: number;
  note: string;
  createdAt: string;
}

export interface TraceExportPayload {
  schemaVersion: 1;
  exportedAt: string;
  source?: string;
  metrics: ObservedExecutionMetrics;
  theoreticalEstimate: {
    timeNotation: string | null;
    spaceNotation: string | null;
    confidence: string | null;
    disclaimer: string;
  };
  bookmarks: TimelineBookmark[];
  range: { fromIndex: number; toIndex: number };
  timeline: Timeline;
}

export interface MetricDelta {
  key: keyof ObservedExecutionMetrics;
  a: number;
  b: number;
  diff: number;
}

export function computeObservedMetrics(timeline: Timeline): ObservedExecutionMetrics {
  let comparisons = 0;
  let writes = 0;
  let swaps = 0;
  let calls = 0;
  let returns = 0;
  let outputLines = 0;
  let peakStackDepth = 0;
  const lineSet = new Set<number>();

  for (const step of timeline) {
    if (step.line > 0) lineSet.add(step.line);
    if (Array.isArray(step.callStack) && step.callStack.length > peakStackDepth) {
      peakStackDepth = step.callStack.length;
    }
    if (Array.isArray(step.consoleOutput)) {
      outputLines += step.consoleOutput.length;
    }
    if (Array.isArray(step.events)) {
      for (const ev of step.events) {
        switch (ev.type) {
          case 'compare':
            comparisons++;
            break;
          case 'write':
          case 'array-write':
          case 'grid-write':
            writes++;
            break;
          case 'swap':
            swaps++;
            break;
          case 'call':
            calls++;
            break;
          case 'return':
            returns++;
            break;
        }
      }
    }
  }

  return {
    totalSteps: timeline.length,
    comparisons,
    writes,
    swaps,
    calls,
    returns,
    outputLines,
    uniqueLines: lineSet.size,
    peakStackDepth,
  };
}

export function compareMetricRuns(
  a: ObservedExecutionMetrics,
  b: ObservedExecutionMetrics,
): MetricDelta[] {
  const keys: (keyof ObservedExecutionMetrics)[] = [
    'totalSteps',
    'comparisons',
    'writes',
    'swaps',
    'calls',
    'returns',
    'uniqueLines',
    'peakStackDepth',
  ];
  return keys.map((key) => ({
    key,
    a: a[key],
    b: b[key],
    diff: b[key] - a[key],
  }));
}

export function buildTraceExportPayload(options: {
  timeline: Timeline;
  analysis?: ComplexityAnalysis | null;
  bookmarks?: TimelineBookmark[];
  source?: string;
  fromIndex?: number;
  toIndex?: number;
}): TraceExportPayload {
  const maxIndex = Math.max(0, options.timeline.length - 1);
  const fromIndex = Math.max(0, Math.min(maxIndex, options.fromIndex ?? 0));
  const toIndex = Math.max(fromIndex, Math.min(maxIndex, options.toIndex ?? maxIndex));
  const sliced = options.timeline.length > 0 ? options.timeline.slice(fromIndex, toIndex + 1) : [];

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    source: options.source,
    metrics: computeObservedMetrics(sliced),
    theoreticalEstimate: {
      timeNotation: options.analysis?.estimate.notation ?? null,
      spaceNotation: options.analysis?.spaceEstimate?.notation ?? null,
      confidence: options.analysis?.estimate.confidence ?? null,
      disclaimer: 'Heuristic estimate for learning guidance only; not a mathematical proof.',
    },
    bookmarks: (options.bookmarks ?? []).filter(
      (b) => b.stepIndex >= fromIndex && b.stepIndex <= toIndex,
    ),
    range: { fromIndex, toIndex },
    timeline: sliced,
  };
}
