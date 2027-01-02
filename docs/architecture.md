# Architecture Reference

This document provides a technical overview of AlgoViz's internal architecture for contributors and developers.

## System Architecture

```text
Web editor → useExecutionEngine → executeCode
  JavaScript → Acorn → Web Worker
  Python     → Pyodide → sys.settrace in a Web Worker
  Java       → Lezer → Godbolt OpenJDK 21
  C#         → Tree-sitter → Godbolt .NET 10.0 CoreCLR
All paths → timeline + complexity analysis → state diff → playback and diagrams
```

## Key Modules

### Responsive Workbench and Loading States

`App.tsx` lazy-loads the home page, documentation, editor, workspace panels, and playback controls. `frontend/components/layout/LoadingSkeleton.tsx` provides layout-matched fallbacks for those deferred surfaces so loading does not flash as an empty panel. The workbench keeps editor and workspace side by side on desktop and switches between them on narrow screens.

The workspace panel selector can display diagrams, variables, the call stack, or complexity. If no diagram is detected, the workspace selects Variables. Array and matrix diagrams virtualize large visible ranges; numeric bar heights use a monotonic square-root scale to make relative ordering legible, not to represent exact proportions.

### Execution Router (`executor.ts`)

The central entry point for all code execution. Routes based on language:

- **C#**: `csharpExecutor.ts` uses `csharpInstrumenter.ts` and `csharpTrace.ts` to inject trace probes, sends source and stdin to Godbolt (`dotnet100csharpcoreclr`) and parses `__AVC__` records.
- **Python** runs in a disposable worker. Vite serves the Pyodide runtime at `/python-runtime/`. The worker returns snapshots and Python AST hints.
- **Java**: `javaExecutor.ts` uses `javaInstrumenter.ts` and `javaTrace.ts` to insert probes, sends source and stdin to Godbolt and parses `__AVJ__` records. The web app loads this path on demand.
- **JavaScript**: Always uses Web Worker with Acorn instrumentation

Results are kept in a small LRU-like in-memory cache (`MAX_CACHE_SIZE = 15`). Only successful runs are cached so transient network outages, compiler errors, or timeouts can be retried immediately.

### C# Executor (`csharpExecutor.ts`)

Handles the C# → Godbolt API pipeline:

1. Instruments C# with `instrumentCSharp`
2. POSTs to `https://godbolt.org/api/compiler/dotnet100csharpcoreclr/compile`
3. Parses `__AVC__` JSON lines from stdout
4. Retries once without variable capture if capture causes a compiler error
5. Returns categorized errors (network vs. compiler)

### C# Instrumenter (`csharpInstrumenter.ts`)

Source-to-source transformation that keeps C# valid while adding trace output:

- Uses Tree-sitter (`tree-sitter-csharp.wasm`) for AST parsing
- Injects `__AlgoViz.Enter()` frame guards and `__AlgoViz.Step(line, method, entry, ...)` calls
- Appends `csharpTrace.ts` helper runtime using `global::System.*` so line numbers never shift

### Web Worker (`executor.worker.ts`)

Worker execution environment for JavaScript:

- Blocks dangerous globals (`fetch`, `WebSocket`, etc.)
- Enforces step limits for infinite loop protection
- Copies each step's variables with `structuredClone`, or with an identity-preserving copy when a function is in scope, so `undefined` stays `undefined` and shared tree nodes stay shared
- Leaves out `let`/`const` names that are still in their temporal dead zone
- Reports errors with partial timeline preservation

### Complexity Analyzer (`complexity.ts`)

Dual-mode complexity estimation:

- **JS mode**: Acorn AST walk detects loops, recursion, sort calls
- **Java and C# mode**: Timeline heuristic infers complexity from hit patterns
- Both modes produce the same `ComplexityAnalysis` data structure

### Tree-sitter Parser (`parser.ts`)

Singleton WASM parser for the C# grammar:

- Lazy initialization with `initParser()`
- Browser compatibility polyfill for `process.versions`
- Used by the C# instrumenter

## Data Flow

### Timeline Format

Every execution step produces an `ExecutionStep`:

```typescript
interface ExecutionStep {
  line: number;           // 1-indexed source line
  variables: VariableMap; // { varName: value }
  callStack: string[];    // ["main", "findMax", ...]
  consoleOutput: ConsoleLog[];
  isError?: boolean;
  errorMessage?: string;
}
```

### Console Output Strategy

The worker stores console output **incrementally** (delta per step). The frontend's `useExecutionEngine` hook reconstructs full history during playback to reduce worker memory usage.

## Error Categories

| Error Type | Source | User Experience |
|---|---|---|
| `instrument` | JS instrumentation failed | Shows instrumentation error |
| `runtime` | Code threw during execution | Shows runtime error with partial trace |
| `timeout` | Exceeded step/time limit | Shows timeout message |
| `worker` | Web Worker crashed | Shows crash message |
| `networkError` | Godbolt unreachable | Displays a connection error |
| `compilerError` | Java or C# compilation failed | Shows compiler diagnostics |

## Build & Deployment

- **Dev**: `npm run dev` — Vite dev server with HMR
- **Lint**: `npm run lint` — ESLint check across the web app, backend, and scripts
- **Type check**: `npm run typecheck` (`tsc --noEmit`) — TypeScript validation for the web app and backend (`algoviz-extension` is excluded and checked with its own `tsconfig.json`)
- **Core unit checks**: `npm run test:core` — verifies timeline structural sharing & swap detection, C# trace parsing, JS complexity analysis, and stdin detection
- **Tracer & fixture checks**: `scripts/check-python-tracer.mts`, `scripts/check-java-tracer.mts`, `scripts/check-csharp-tracer.mts`, `npm run test:csharp-ext`, and `npm run test:fixtures`
- **Build**: `npm run build` — Static site generation
- **Preview**: `npm run preview` — Local production preview

GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck, `test:core`, the website build, the language tracer checks, fixture checks, and the VS Code extension build on every push and pull request.
