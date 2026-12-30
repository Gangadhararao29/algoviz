import type { ExecutionConfig, Timeline, ConsoleLog } from '../../../types';
import { analyzeComplexity } from '../../analysis/complexity';
import { instrumentCSharp } from '../transpiler/csharpInstrumenter';

const GODBOLT_CSHARP_URL = 'https://godbolt.org/api/compiler/dotnet100csharpcoreclr/compile';

interface OutputLine {
  text: string;
  tag?: { line: number; text: string };
}

interface CSharpResponse {
  code: number;
  didExecute: boolean;
  timedOut?: boolean;
  truncated?: boolean;
  stdout?: OutputLine[];
  stderr?: OutputLine[];
  buildResult?: { stdout?: OutputLine[]; stderr?: OutputLine[]; code?: number };
}

export function parseCSharpTrace(output: string): Timeline {
  const timeline: Timeline = [];
  let logs: ConsoleLog[] = [];
  for (const row of output.split(/\r?\n/)) {
    const marker = row.indexOf('__AVC__[');
    if (marker < 0) {
      if (row) logs.push({ type: 'log', message: row });
      continue;
    }
    if (marker) logs.push({ type: 'log', message: row.slice(0, marker) });
    const [line, callStack, variables, entry] = JSON.parse(row.slice(marker + 7));
    timeline.push({
      line,
      callStack,
      variables,
      consoleOutput: logs,
      events: entry
        ? [{ type: 'call', line, variable: callStack.at(-1), after: callStack.length }]
        : [],
    });
    logs = [];
  }
  if (logs.length) {
    if (!timeline.length) {
      timeline.push({ line: 1, variables: {}, callStack: ['Main'], consoleOutput: [] });
    }
    timeline[timeline.length - 1].consoleOutput.push(...logs);
  }
  return timeline;
}

function getBuildDiagnostics(result: CSharpResponse): OutputLine[] {
  const combined = [...(result.buildResult?.stdout ?? []), ...(result.buildResult?.stderr ?? [])];
  return combined.length > 0 ? combined : (result.stderr ?? []);
}

function isErrorLine(line: OutputLine): boolean {
  if (line.tag && typeof (line.tag as { severity?: number }).severity === 'number') {
    return (line.tag as { severity?: number }).severity === 3;
  }
  return /\berror\s+CS\d+/i.test(line.text);
}

function formatCompilerErrors(lines: OutputLine[]): string {
  // eslint-disable-next-line no-control-regex
  const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');
  const errorOnly = lines.filter(isErrorLine);
  const source = errorOnly.length > 0 ? errorOnly : lines.filter((l) => stripAnsi(l.text).trim() !== 'Build failed');
  const formatted = source
    .map((line) => {
      const text = stripAnsi(line.text).trim();
      if (!text) return '';
      if (line.tag?.line) {
        const msg = line.tag.text;
        return `Line ${line.tag.line} — ${msg}`;
      }
      const match = text.match(/(?:example\.cs|<source>)\((\d+)(?:,\d+)?\):\s*(?:error|warning)\s*(CS\d+:\s*.+)/i);
      if (match) return `Line ${match[1]} — ${match[2]}`;
      return text;
    })
    .filter(Boolean);
  let output = formatted.join('\n');
  if (/CS5001/i.test(output)) {
    output += ' (Include a static void Main() method or top-level statements.)';
  }
  return output || 'C# compilation failed. Include a static void Main() method or top-level statements.';
}

function shouldRetryWithoutCapture(diagnostics: OutputLine[]): boolean {
  return diagnostics.some(
    (s) =>
      isErrorLine(s) &&
      (s.text.includes('__AlgoViz.') ||
        /CS(?:0165|0177|0030|0306|8175|1628)\b/.test(s.text) ||
        /Cannot convert type .+ to 'object'/i.test(s.text)),
  );
}

export async function executeCSharp(code: string, config?: ExecutionConfig) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config?.timeoutMs ?? 30000);
  try {
    async function compile(source: string): Promise<CSharpResponse> {
      const response = await fetch(GODBOLT_CSHARP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          source,
          options: {
            executeParameters: {
              args: '',
              stdin: config?.stdin ?? config?.inputValues?.join('\n') ?? '',
            },
            compilerOptions: { executorRequest: true },
          },
        }),
      });
      if (!response.ok) throw new Error('C# compiler returned HTTP ' + response.status);
      return response.json();
    }

    let result = await compile(await instrumentCSharp(code, config?.maxSteps));

    // Fall back to line and stack tracing only if variable capture fails to compile
    // (for example, definite-assignment edge cases or ref structs).
    if (!result.didExecute && result.code !== 0 && shouldRetryWithoutCapture(getBuildDiagnostics(result))) {
      result = await compile(await instrumentCSharp(code, config?.maxSteps, false));
    }

    const errors = getBuildDiagnostics(result);
    if (!result.didExecute) {
      throw new Error(formatCompilerErrors(errors));
    }
    if (result.truncated || result.timedOut) {
      throw new Error('C# run exceeded the output or time limit. Try a smaller input.');
    }

    const timeline = parseCSharpTrace((result.stdout ?? []).map((s) => s.text).join('\n'));
    const stderr = (result.stderr ?? []).map((s) => s.text).join('\n');
    if (result.code !== 0) {
      throw new Error(stderr || 'C# exited with code ' + result.code);
    }
    if (!timeline.length) {
      throw new Error('No C# steps recorded. Include static void Main() or top-level statements.');
    }
    if (stderr) {
      timeline[timeline.length - 1].consoleOutput.push({ type: 'error', message: stderr });
    }
    return { timeline, analysis: analyzeComplexity(code, timeline) };
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('C# compilation or execution timed out. Try a smaller program.', {
        cause: error,
      });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
