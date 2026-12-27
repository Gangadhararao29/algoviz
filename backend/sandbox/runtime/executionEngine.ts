import type { ConsoleLog, ErrorType, ExecutionResult, Timeline } from '../../../types';

export type SupportedLanguage = 'javascript' | 'python' | 'java' | 'cpp' | 'csharp';

export type ExecutionEnvironment = 'browser' | 'vscode-extension' | 'node';

/**
 * Standardized error categories across all language execution engines.
 * Extends the legacy `ErrorType` with language detection, compilation,
 * cancellation, trace parsing, and visualization categories.
 */
export type ExecutionEngineErrorCategory =
  | 'language-detection'
  | 'instrumentation'
  | 'compilation'
  | 'runtime'
  | 'timeout'
  | 'cancellation'
  | 'trace-parsing'
  | 'visualization';

export interface ClassifiedExecutionError {
  category: ExecutionEngineErrorCategory;
  message: string;
  line?: number;
  hint?: string;
  rawError?: string;
}

export interface ExecutionOptions {
  stdin?: string;
  maxSteps?: number;
  timeoutMs?: number;
  fileName?: string;
  signal?: AbortSignal;
}

export interface ExecutionCapabilities {
  supportsStdin: boolean;
  supportsBreakpoints: boolean;
  supportsObjectIdentity: boolean;
  supportsCallStack: boolean;
  isSandboxed: boolean;
  environments: readonly ExecutionEnvironment[];
  executionMethod: string;
}

export interface NormalizedExecutionMetadata {
  language: SupportedLanguage;
  engineId: string;
  durationMs: number;
  stepCount: number;
  sourceLines: number;
  maxCallDepth: number;
}

export interface NormalizedExecutionResult extends ExecutionResult {
  metadata: NormalizedExecutionMetadata;
  classifiedError?: ClassifiedExecutionError;
}

/**
 * Conceptual contract shared between AlgoViz execution engines and the visualizer.
 * Existing engines can adopt this incrementally without rewriting working runners.
 */
export interface ExecutionEngine {
  readonly language: SupportedLanguage;
  execute(source: string, options?: ExecutionOptions): Promise<ExecutionResult>;
  getCapabilities(): ExecutionCapabilities;
}

export const LANGUAGE_CAPABILITIES: Record<SupportedLanguage, ExecutionCapabilities> = {
  javascript: {
    supportsStdin: true,
    supportsBreakpoints: true,
    supportsObjectIdentity: false,
    supportsCallStack: true,
    isSandboxed: true,
    environments: ['browser', 'vscode-extension'],
    executionMethod: 'Acorn instrumentation in a Web Worker',
  },
  python: {
    supportsStdin: true,
    supportsBreakpoints: true,
    supportsObjectIdentity: false,
    supportsCallStack: true,
    isSandboxed: true,
    environments: ['browser'],
    executionMethod: 'Pyodide (WebAssembly) in a Web Worker',
  },
  java: {
    supportsStdin: true,
    supportsBreakpoints: true,
    supportsObjectIdentity: false,
    supportsCallStack: true,
    isSandboxed: true,
    environments: ['browser'],
    executionMethod: 'Lezer instrumentation + remote OpenJDK 21 on Godbolt',
  },
  cpp: {
    supportsStdin: true,
    supportsBreakpoints: true,
    supportsObjectIdentity: true,
    supportsCallStack: true,
    isSandboxed: true,
    environments: ['browser', 'vscode-extension'],
    executionMethod: 'Tree-sitter instrumentation + local Wasm Clang or remote GCC (Godbolt)',
  },
  csharp: {
    supportsStdin: true,
    supportsBreakpoints: true,
    supportsObjectIdentity: true,
    supportsCallStack: true,
    // Runs as a local .NET process; timeouts and step limits do not provide OS sandboxing.
    isSandboxed: false,
    environments: ['vscode-extension', 'node'],
    executionMethod: 'Local .NET SDK execution in an isolated temp directory per run',
  },
};

function extractErrorLine(message: string): number | undefined {
  // Matches C#/MSBuild `File.cs(12,5): error ...`
  const csMatch = message.match(/\.cs\((\d+),\d+\):\s*error\b/i);
  if (csMatch) return Number(csMatch[1]);
  // Matches GCC/Clang `main.cpp:12:5: error:`
  const cppMatch = message.match(/:\s*(\d+):\d+:\s*error\b/i) || message.match(/\.(?:cpp|cc|c|java|py|js|ts):(\d+)(?::\d+)?/i);
  if (cppMatch) return Number(cppMatch[1]);
  // Matches generic `line 12`
  const lineMatch = message.match(/\bline\s+(\d+)\b/i);
  if (lineMatch) return Number(lineMatch[1]);
  return undefined;
}

/**
 * Classify an execution error into one of the 8 standardized categories
 * with an optional 1-based source line and actionable hint.
 */
export function classifyExecutionError(
  error: string,
  errorType?: ErrorType,
  source?: string,
): ClassifiedExecutionError {
  const message = error.trim();
  const rawLine = extractErrorLine(message);
  const maxLines = source ? source.split(/\r?\n/).length : undefined;
  const line =
    rawLine !== undefined && rawLine >= 1 && (maxLines === undefined || rawLine <= maxLines)
      ? rawLine
      : undefined;

  if (/\b(?:cancelled|canceled|aborted)\b/i.test(message)) {
    return {
      category: 'cancellation',
      message,
      line,
      hint: 'Execution was cancelled before finishing. Re-run when ready.',
      rawError: error,
    };
  }
  if (errorType === 'timeout' || /\btimed?\s*out\b/i.test(message)) {
    return {
      category: 'timeout',
      message,
      line,
      hint: 'Check for infinite loops or reduce the input size.',
      rawError: error,
    };
  }
  if (
    /\b(?:no Main method|ASP\.NET Core|unsupported language|unknown language|could not detect language)\b/i.test(
      message,
    )
  ) {
    return {
      category: 'language-detection',
      message,
      line,
      hint: 'Ensure the file matches a supported standalone program format with an entry point.',
      rawError: error,
    };
  }
  if (errorType === 'instrument' || /\binstrumentation\s*(?:error|failed)\b/i.test(message)) {
    return {
      category: 'instrumentation',
      message,
      line,
      hint: 'Simplify complex syntax near the highlighted line and try again.',
      rawError: error,
    };
  }
  if (/\b(?:parse\s*error|malformed trace|no\s+\w+\s+steps recorded)\b/i.test(message)) {
    return {
      category: 'trace-parsing',
      message,
      line,
      hint: 'The execution finished but its trace output could not be parsed cleanly.',
      rawError: error,
    };
  }
  if (/\b(?:visualiz(?:er|ation)\s+error|render\s+error)\b/i.test(message)) {
    return {
      category: 'visualization',
      message,
      line,
      hint: 'Inspect the raw variables panel for this step.',
      rawError: error,
    };
  }
  if (
    errorType === 'transpile' ||
    /\berror\s+CS\d{4}\b/i.test(message) ||
    /\bbuild failed\b/i.test(message) ||
    /\bcompil(?:e|ation)\s+failed\b/i.test(message) ||
    /\bsyntax\s*error\b/i.test(message)
  ) {
    return {
      category: 'compilation',
      message,
      line,
      hint: line ? `Fix the syntax or type error on line ${line}.` : 'Fix the reported compiler error.',
      rawError: error,
    };
  }

  return {
    category: 'runtime',
    message,
    line,
    hint: line ? `Check the runtime values and control flow near line ${line}.` : 'Check program inputs and runtime exceptions.',
    rawError: error,
  };
}

/**
 * Normalize a raw timeline so every step adheres to the invariants expected by the visualizer:
 * - 1-based line numbers clamped to `[1, max(1, sourceLineCount)]`
 * - non-empty `callStack`
 * - plain-object `variables`
 * - array `consoleOutput`
 */
export function normalizeTimeline(timeline: Timeline, sourceLineCount: number): Timeline {
  const maxLine = Math.max(1, sourceLineCount);
  return timeline.map((step) => {
    const rawLine = typeof step.line === 'number' && Number.isFinite(step.line) ? Math.trunc(step.line) : 1;
    const line = Math.min(maxLine, Math.max(1, rawLine));
    const callStack =
      Array.isArray(step.callStack) && step.callStack.length > 0 ? step.callStack.map(String) : ['main'];
    const variables =
      step.variables && typeof step.variables === 'object' && !Array.isArray(step.variables)
        ? step.variables
        : {};
    const consoleOutput: ConsoleLog[] = Array.isArray(step.consoleOutput) ? step.consoleOutput : [];
    return {
      ...step,
      line,
      callStack,
      variables,
      consoleOutput,
    };
  });
}

export function computeExecutionMetadata(
  language: SupportedLanguage,
  timeline: Timeline,
  source: string,
  startMs: number,
  engineId: string,
): NormalizedExecutionMetadata {
  const sourceLines = source.split(/\r?\n/).length;
  let maxCallDepth = 0;
  for (const step of timeline) {
    if (Array.isArray(step.callStack) && step.callStack.length > maxCallDepth) {
      maxCallDepth = step.callStack.length;
    }
  }
  return {
    language,
    engineId,
    durationMs: Math.max(0, Date.now() - startMs),
    stepCount: timeline.length,
    sourceLines,
    maxCallDepth,
  };
}
