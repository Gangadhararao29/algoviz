import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile, spawn } from 'child_process';
import type { ComplexityAnalysis, ConsoleLog, Timeline } from '../../../types';
import { analyzeComplexity } from '../../../backend/analysis/complexity';
import { detectCSharpFileKind, instrumentCSharp } from './csharpInstrumenter';

export interface CSharpExecutionResult {
  timeline: Timeline;
  analysis: ComplexityAnalysis | null;
  error?: string;
}

let cachedTfm: string | null = null;

function detectTargetFramework(): Promise<string> {
  if (cachedTfm) return Promise.resolve(cachedTfm);
  return new Promise((resolve) => {
    execFile('dotnet', ['--version'], { timeout: 10000 }, (err, stdout) => {
      if (err) {
        resolve('net8.0');
        return;
      }
      const major = stdout.trim().match(/^(\d+)\./)?.[1];
      cachedTfm = major ? `net${major}.0` : 'net8.0';
      resolve(cachedTfm);
    });
  });
}

function runCommand(
  cmd: string,
  args: string[],
  options: { cwd: string; stdin?: string; timeoutMs: number; signal?: AbortSignal },
): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  cancelled: boolean;
  spawnError?: Error;
}> {
  if (options.signal?.aborted) {
    return Promise.resolve({ stdout: '', stderr: '', exitCode: null, timedOut: false, cancelled: true });
  }
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let cancelled = false;
    const child = spawn(cmd, args, {
      cwd: options.cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' },
    });
    const onAbort = () => {
      cancelled = true;
      child.kill();
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, options.timeoutMs);

    const cleanup = () => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    };

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      cleanup();
      resolve({ stdout, stderr, exitCode: 1, timedOut: false, cancelled, spawnError: err });
    });
    child.on('close', (code) => {
      cleanup();
      resolve({ stdout, stderr, exitCode: code, timedOut, cancelled });
    });

    if (options.stdin) {
      child.stdin.write(options.stdin);
    }
    child.stdin.end();
  });
}

export function parseCSharpTrace(output: string): Timeline {
  const timeline: Timeline = [];
  let logs: ConsoleLog[] = [];
  for (const row of output.split(/\r?\n/)) {
    const marker = row.indexOf('__AVCS__[');
    if (marker < 0) {
      if (row) logs.push({ type: 'log', message: row });
      continue;
    }
    if (marker > 0) logs.push({ type: 'log', message: row.slice(0, marker) });
    try {
      const [line, callStack, variables, entry] = JSON.parse(row.slice(marker + 8));
      timeline.push({
        line,
        callStack: Array.isArray(callStack) ? callStack : ['Main'],
        variables: variables && typeof variables === 'object' ? variables : {},
        consoleOutput: logs,
        events: entry
          ? [{ type: 'call', line, variable: Array.isArray(callStack) ? callStack[callStack.length - 1] : 'Main', after: Array.isArray(callStack) ? callStack.length : 1 }]
          : [],
      });
      logs = [];
    } catch {
      logs.push({ type: 'log', message: row });
    }
  }
  if (logs.length > 0) {
    if (timeline.length === 0) {
      timeline.push({ line: 1, variables: {}, callStack: ['Main'], consoleOutput: [] });
    }
    timeline[timeline.length - 1].consoleOutput.push(...logs);
  }
  return timeline;
}

function removeTempDir(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup; never mask the execution result or fail another run.
  }
}

export async function executeCSharp(
  source: string,
  options?: { stdin?: string; maxSteps?: number; timeoutMs?: number; fileName?: string; signal?: AbortSignal },
): Promise<CSharpExecutionResult> {
  const kind = detectCSharpFileKind(source);
  if (kind === 'aspnet-api') {
    return {
      timeline: [],
      analysis: null,
      error:
        'This looks like an ASP.NET Core / enterprise .NET file (controller, service, DbContext, or host builder) that requires its project packages, DI container, and HTTP host to run. To visualize logic from it, copy the algorithm or method into a standalone .cs snippet with a static Main method or top-level statements.',
    };
  }
  if (kind === 'library') {
    return {
      timeline: [],
      analysis: null,
      error:
        'No Main method or top-level statements found. Add a `static void Main()` (or top-level code calling the method you want to trace) to visualize this C# file.',
    };
  }
  if (options?.signal?.aborted) {
    return {
      timeline: [],
      analysis: null,
      error: 'C# execution cancelled.',
    };
  }

  const tfm = await detectTargetFramework();
  // Create a unique temp project directory per execution so concurrent runs
  // (including across multiple VS Code windows) never overwrite each other.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'algoviz-cs-'));
  try {
    const fileName = options?.fileName ? path.basename(options.fileName) : 'Program.cs';
    const csprojPath = path.join(dir, 'AlgoVizRun.csproj');
    const sourcePath = path.join(dir, 'Program.cs');
    const dllPath = path.join(dir, 'bin', 'Debug', tfm, 'AlgoVizRun.dll');

    const csproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>${tfm}</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>disable</Nullable>
    <EnableDefaultCompileItems>true</EnableDefaultCompileItems>
  </PropertyGroup>
</Project>
`;

    fs.writeFileSync(csprojPath, csproj, 'utf8');
    fs.writeFileSync(sourcePath, instrumentCSharp(source, options?.maxSteps ?? 2000, fileName), 'utf8');

    const build = await runCommand(
      'dotnet',
      ['build', csprojPath, '--nologo', '-v', 'quiet'],
      {
        cwd: dir,
        timeoutMs: 60000,
        signal: options?.signal,
      },
    );
    if (build.cancelled) {
      return {
        timeline: [],
        analysis: null,
        error: 'C# compilation cancelled.',
      };
    }
    if (build.spawnError) {
      return {
        timeline: [],
        analysis: null,
        error: 'Could not start `dotnet`. Install the .NET SDK to visualize C# files.',
      };
    }
    if (build.timedOut) {
      return {
        timeline: [],
        analysis: null,
        error: 'C# compilation timed out.',
      };
    }
    if (build.exitCode !== 0) {
      return {
        timeline: [],
        analysis: null,
        error: (build.stderr || build.stdout).trim() || `C# build failed with code ${build.exitCode}.`,
      };
    }

    const runTimeoutMs = options?.timeoutMs ?? 10000;
    const run = await runCommand('dotnet', [dllPath], {
      cwd: dir,
      stdin: options?.stdin,
      timeoutMs: runTimeoutMs,
      signal: options?.signal,
    });
    if (run.cancelled) {
      return {
        timeline: [],
        analysis: null,
        error: 'C# execution cancelled.',
      };
    }
    if (run.spawnError) {
      return {
        timeline: [],
        analysis: null,
        error: 'Could not start `dotnet`. Install the .NET SDK to visualize C# files.',
      };
    }
    if (run.timedOut) {
      return {
        timeline: [],
        analysis: null,
        error: `C# execution timed out after ${runTimeoutMs / 1000}s.`,
      };
    }

    const timeline = parseCSharpTrace(run.stdout);
    if (run.exitCode !== 0 && timeline.length === 0) {
      return {
        timeline: [],
        analysis: null,
        error: run.stderr.trim() || run.stdout.trim() || `C# exited with code ${run.exitCode}.`,
      };
    }
    if (run.exitCode !== 0) {
      return {
        timeline,
        analysis: analyzeComplexity(source, timeline),
        error: run.stderr.trim() || `C# exited with code ${run.exitCode}.`,
      };
    }
    if (timeline.length === 0) {
      return {
        timeline: [],
        analysis: null,
        error: 'No C# steps recorded. Include a class with a static Main method.',
      };
    }
    if (run.stderr.trim()) {
      timeline[timeline.length - 1].consoleOutput.push({ type: 'error', message: run.stderr.trim() });
    }
    return {
      timeline,
      analysis: analyzeComplexity(source, timeline),
    };
  } finally {
    removeTempDir(dir);
  }
}
