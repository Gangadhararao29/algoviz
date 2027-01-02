import { Timeline, ExecutionConfig, ErrorType, ComplexityAnalysis } from '../../../types';

// We use Vite's ?worker feature to correctly bundle the worker and resolve its URL
import ExecutorWorker from './executor.worker?worker&inline';

/** Default execution timeout (ms) */
const DEFAULT_TIMEOUT_MS = 5000;

export interface ExecuteResult {
  timeline: Timeline;
  errorType?: ErrorType;
  analysis?: ComplexityAnalysis | null;
}

const executionCache = new Map<string, ExecuteResult>();
const MAX_CACHE_SIZE = 15;

export const executeCode = async (
  userCode: string,
  language: string = 'javascript',
  config?: ExecutionConfig,
): Promise<ExecuteResult> => {
  const timeoutMs = config?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheKey = JSON.stringify({
    language,
    code: userCode,
    config: { ...config, timeoutMs },
  });

  if (executionCache.has(cacheKey)) {
    return executionCache.get(cacheKey)!;
  }

  let result: ExecuteResult;

  if (language === 'python') {
    const { executePython } = await import('./pythonExecutor');
    result = await executePython(userCode, config);
  } else if (language === 'java') {
    const { executeJava } = await import('./javaExecutor');
    result = await executeJava(userCode, config);
  } else if (language === 'csharp' || language === 'c#') {
    const { executeCSharp } = await import('./csharpExecutor');
    result = await executeCSharp(userCode, config);
  } else {
    // ── Browser Web Worker (JavaScript) ──
    result = await executeInWorker(userCode, language, config, timeoutMs);
  }

  // Save successful results to cache so transient outages or timeouts can be retried
  if (!result.errorType && !result.timeline.at(-1)?.isError) {
    if (executionCache.size >= MAX_CACHE_SIZE) {
      const firstKey = executionCache.keys().next().value;
      if (firstKey !== undefined) executionCache.delete(firstKey);
    }
    executionCache.set(cacheKey, result);
  }

  return result;
};

/**
 * Execute code inside a sandboxed Web Worker.
 * Used for JavaScript execution only.
 */
function executeInWorker(
  userCode: string,
  language: string,
  config: ExecutionConfig | undefined,
  timeoutMs: number,
): Promise<ExecuteResult> {
  return new Promise((resolve) => {
    const worker = new ExecutorWorker();
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      resolve({
        timeline: [
          {
            line: 0,
            variables: {},
            callStack: ['main'],
            consoleOutput: [
              {
                type: 'error',
                message: `Execution timed out after ${timeoutMs / 1000}s. Possible infinite loop or heavy computation.`,
              },
            ],
            isError: true,
            errorMessage: `Execution timed out after ${timeoutMs / 1000}s.`,
          },
        ],
        errorType: 'timeout',
      });
    }, timeoutMs);

    worker.onmessage = (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();

      const { type, timeline, errorType, analysis } = e.data;
      resolve({
        timeline: timeline || [],
        errorType: type === 'error' ? errorType || 'runtime' : undefined,
        analysis: analysis || null,
      });
    };

    worker.onerror = (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({
        timeline: [
          {
            line: 0,
            variables: {},
            callStack: ['main'],
            consoleOutput: [{ type: 'error', message: `Worker crashed: ${e.message}` }],
            isError: true,
            errorMessage: e.message,
          },
        ],
        errorType: 'worker',
        analysis: null,
      });
    };

    worker.postMessage({
      userCode,
      language,
      config: {
        maxSteps: config?.maxSteps,
        inputValues: config?.inputValues,
      },
    });
  });
}
