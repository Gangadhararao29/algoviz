# The C# Execution Engine

AlgoViz executes C# programs using **.NET 10.0 CoreCLR** on [Godbolt](https://godbolt.org/) combined with client-side Tree-sitter instrumentation.

## Pipeline Overview

```
C# Source Code
  │
  ├─ 1. Parse with web-tree-sitter (tree-sitter-csharp.wasm)
  │     └─ Inject __AlgoViz.Enter() frame guards and __AlgoViz.Step() calls
  ├─ 2. Append C# trace helper runtime (csharpTrace.ts)
  │     └─ Uses global::System.* so user line numbers never shift
  ├─ 3. Compile & Run on Godbolt (dotnet100csharpcoreclr)
  │     └─ Sends instrumented code + stdin
  ├─ 4. Fallback Retry (if capture hits CS0165 / CS0177 / __AlgoViz error)
  │     └─ Re-instruments with line & stack tracing only (capture = false)
  └─ 5. Parse __AVC__ JSON lines from stdout → Timeline + Complexity Analysis
```

## Key Components

### 1. Source Instrumentation (`csharpInstrumenter.ts`)
Uses `web-tree-sitter` with `public/tree-sitter-csharp.wasm` to parse both top-level statements and classic `class Program` / `static void Main` programs. It handles:
- Methods, constructors, local functions, and top-level global statements
- `for`, `foreach`, `while`, `do`, `if`/`else`, `switch`, `try`/`catch`/`finally`, `using`, and `lock` blocks
- Wrapping single-statement braceless control bodies so every iteration and branch is traced
- Skipping `out` parameters and `ref`/`out`/`in`/`params`/`const` locals from capture expressions

### 2. Trace Runtime (`csharpTrace.ts`)
Appended *after* the user's source code so compiler diagnostics and traced line numbers match the editor 1:1. It tracks call frames explicitly via `using var __avf = __AlgoViz.Enter(name)` and serializes primitives, enums, strings, `StringBuilder`, 1D/2D arrays, dictionaries, `IEnumerable` collections (`List<T>`, `Stack<T>`, `Queue<T>`, `HashSet<T>`), and user-defined classes/structs with circular-reference protection.

### 3. Remote Executor (`csharpExecutor.ts`)
Posts the instrumented source and optional `stdin` to `https://godbolt.org/api/compiler/dotnet100csharpcoreclr/compile` with `executorRequest: true`. Standard output is split between regular user output and `__AVC__` trace frames, and compiler diagnostics are formatted as `Line N — CSxxxx: message`.

## Privacy Notice

Running C# sends your instrumented code and standard input to Godbolt's public API. Avoid entering secrets or sensitive data. No API keys are required.
