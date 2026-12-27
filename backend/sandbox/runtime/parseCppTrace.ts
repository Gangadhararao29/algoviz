import type { Timeline } from '../../../types';

/**
 * Parse `__TRACE__{...}__TRACE__` blocks emitted by the C++ instrumenter into a Timeline.
 * Shared by both the local Wasm Clang engine and the remote Godbolt GCC executor.
 */
export function parseCppTraceOutput(stdout: string, sourceLabel: string): Timeline {
  const timeline: Timeline = [];
  let currentLogs: { type: 'log' | 'error'; message: string }[] = [];

  const traceRegex = /__TRACE__(\{.*?\})__TRACE__/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = traceRegex.exec(stdout)) !== null) {
    // Everything between lastIndex and match.index is normal stdout printed before this trace
    const normalText = stdout.slice(lastIndex, match.index);
    if (normalText) {
      for (const line of normalText.split('\n')) {
        if (line.trim()) {
          currentLogs.push({ type: 'log', message: line });
        }
      }
    }

    try {
      const traceData = JSON.parse(match[1]);
      timeline.push({
        line: traceData.line,
        variables: traceData.variables || {},
        callStack: Array.isArray(traceData.callStack) ? traceData.callStack : ['main'],
        consoleOutput: [...currentLogs],
        events: Array.isArray(traceData.events) ? traceData.events : [],
      });
      currentLogs = [];
    } catch {
      console.warn(`[${sourceLabel}] Skipped malformed trace block:`, match[1]);
    }

    lastIndex = traceRegex.lastIndex;
  }

  // Handle any trailing normal output after the last trace
  const trailingText = stdout.slice(lastIndex);
  if (trailingText) {
    for (const line of trailingText.split('\n')) {
      if (line.trim()) {
        currentLogs.push({ type: 'log', message: line });
      }
    }
  }

  if (currentLogs.length > 0 && timeline.length > 0) {
    timeline[timeline.length - 1].consoleOutput.push(...currentLogs);
  }

  return timeline;
}
