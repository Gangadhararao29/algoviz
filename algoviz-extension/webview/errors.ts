// Turns raw compiler / runtime errors into something a student can read, and maps
// compiler line numbers (which point into the instrumented source) back to the user's file.

export interface ParsedProblem {
  line: number; // 1-based line in the user's file, 0 when unknown
  message: string;
}

export interface ParsedError {
  kind: 'compile' | 'runtime' | 'tracer' | 'network' | 'other';
  title: string;
  summary: string;
  problems: ParsedProblem[];
  details: string;
}

const FORMATTED_CS = /^Line\s+(\d+)\s+[—-]\s+(.*)$/;
const RAW_CS = /^\s*(?:example\.cs|<source>|[^\r\n]+\.cs)\((\d+)(?:,\d+)?\):\s*(?:error|warning)\s*(CS\d+:\s*.*?)\r?$/i;

function cleanMessage(message: string) {
  return message.replace(/\s*\[[^\]]+\.csproj\]\s*$/, '').replace(/‘|’/g, "'").trim();
}

export function parseError(raw: string, _code: string, errorLine?: number): ParsedError {
  const text = raw.replace(/\u001b\[[0-9;]*m/g, '').trim();
  const lines = text.split(/\r?\n/);

  if (/failed to fetch|network|ENOTFOUND|ECONNREFUSED|timed? ?out/i.test(text) && !FORMATTED_CS.test(lines[0]) && !RAW_CS.test(lines[0])) {
    return {
      kind: 'network',
      title: 'Couldn’t reach the C# compiler',
      summary: 'The remote .NET compiler did not answer. Check your internet connection and try again.',
      problems: [],
      details: text,
    };
  }

  const problems: ParsedProblem[] = [];
  let mentionsTracer = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const formattedMatch = trimmed.match(FORMATTED_CS);
    const rawMatch = formattedMatch ? null : trimmed.match(RAW_CS);
    const match = formattedMatch ?? rawMatch;
    if (!match) continue;
    const line = Number(match[1]) || 0;
    const message = cleanMessage(match[2]);
    if (/__AlgoViz\.|__avf\d+/.test(message)) mentionsTracer = true;
    if (!problems.some((p) => p.line === line && p.message === message)) problems.push({ line, message });
  }

  if (problems.length > 0) {
    const tracerOnly = mentionsTracer && problems.every((p) => /__AlgoViz\.|__avf\d+/.test(p.message));
    if (tracerOnly) {
      return {
        kind: 'tracer',
        title: 'AlgoViz couldn’t trace this file',
        summary: 'Your code is fine. The code AlgoViz adds to record each step didn’t compile for one of your types. Please report it with the details below.',
        problems: problems.filter((p) => p.line > 0).map((p) => ({ ...p, message: 'AlgoViz couldn’t record the variables on this line.' })),
        details: text,
      };
    }
    const real = problems.filter((p) => !/__AlgoViz\.|__avf\d+/.test(p.message));
    const shown = real.length ? real : problems;
    return {
      kind: 'compile',
      title: shown.length === 1 ? 'Compile error' : `${shown.length} compile errors`,
      summary: shown[0].message,
      problems: shown,
      details: text,
    };
  }

  const firstLine = cleanMessage(lines[0] || 'Execution failed').replace(/^Runtime Error:\s*/i, '');
  return {
    kind: /error/i.test(text) || errorLine ? 'runtime' : 'other',
    title: 'Runtime error',
    summary: firstLine,
    problems: errorLine ? [{ line: errorLine, message: firstLine }] : [],
    details: lines.length > 1 ? text : '',
  };
}
