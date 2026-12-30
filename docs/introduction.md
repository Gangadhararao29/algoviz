# Introduction to AlgoViz

Welcome to the **AlgoViz** documentation.

AlgoViz is an interactive code execution visualizer designed to make algorithm state visible while a program is running. Instead of forcing students to mentally simulate loops, recursion, and container mutations, the app turns execution into something they can watch.

## What Problem AlgoViz Is Solving

Most beginners do not struggle because they cannot read syntax. They struggle because they cannot yet connect:

- a line of code
- the variables currently in memory
- the active call stack frame
- the console output that appears later
- the algorithm's changing shape over time

AlgoViz exists to collapse that gap.

The product is especially useful when teaching or learning:

- recursion
- sorting algorithms
- graph traversal
- pointer-style index movement
- dynamic programming tables
- debugging logic mistakes step by step
- understanding time complexity through visualization

## The Core Philosophy

AlgoViz is not trying to be a full IDE debugger replacement.

It is trying to be a **state-first learning surface**. That means the most important questions always stay visible:

- What line is active right now?
- What variables changed?
- Which function called this one?
- What is on the call stack?
- What did the program print at this moment?
- What is the time complexity of this algorithm?

This is also why the interface leans toward bold contrast, strong panel boundaries, and obvious hierarchy. The design is meant to feel instructional and confident rather than minimal for its own sake.

## How the Platform Processes Code

Internally, AlgoViz treats source code differently based on the language:

### JavaScript
```
Source code → Acorn AST → tracer injection → Web Worker → timeline → UI
```

### Python (web)

Choose **main.py** to run single-file scripts locally in Pyodide. The runtime loads on the first run.

### Java 21 (web)

Choose **Main.java**. Lezer adds tracing to a single file, then Godbolt receives the source and standard input. Explore the recorded steps, diagrams and console in the browser. Avoid sensitive data.

### C# (.NET 10.0 on Godbolt)
```
Source code → Tree-sitter AST → __AlgoViz.Step() injection → Godbolt (.NET 10.0 CoreCLR) → timeline → UI
```

Choose **Program.cs** to run single-file C# programs (top-level statements or classic `Main`). Godbolt receives the instrumented source and standard input; avoid sensitive data.

## Why the Browser Matters

AlgoViz deliberately runs in the browser because that makes the experience:

- immediate
- shareable
- deployment-light
- classroom-friendly

JavaScript and Python run in browser workers. Java 21 and C# (.NET 10.0) compile and execute remotely on Godbolt.

## What Makes AlgoViz Different

Four product choices define the platform:

1. **Timeline over black-box execution**
   Every run aims to produce a replayable history, not just a final answer.

2. **Consistent remote execution for compiled languages**
   Java 21 and C# (.NET 10.0) both compile on Godbolt with standard input support and zero local toolchain setup.

3. **Complexity estimates with trace context**
   JavaScript and Python estimates use source structure while Java and C# use source and trace patterns. Treat them as learning aids, not proofs of asymptotic bounds.

4. **Algorithm-aware UX**
   Templates, pointer tracking, stack views, and state panels are built around the kinds of code students actually practice.

## Documentation Structure

The docs are organized around the same layers the app uses internally:

- [Setup & Installation](./setup-guide.md) — Getting the project running locally
- [Features & UI Layouts](./features-and-ui.md) — What each panel does and how the workbench works
- [Python Execution Engine](./python-engine.md) — Local tracing and examples
- [Java Execution Engine](./java-engine.md) — Single-file execution, standard input and tracing limits
- [C# Execution Engine](./csharp-engine.md) — How C# is instrumented and traced via Godbolt
- [Instrumentation Sandbox](./instrumentation-sandbox.md) — How code becomes an observable timeline
- [Complexity Analysis](./complexity-analysis.md) — How time complexity is estimated
- [Template Library & Palette](./templates-and-palette.md) — Pre-built algorithm examples
- [Architecture Reference](./architecture.md) — Technical module and data flow overview

If you want the shortest path through the architecture:

1. Start with the C# engine if you want to understand how Tree-sitter instrumentation works with Godbolt.
2. Continue to the instrumentation sandbox to see how traces become timeline frames.
3. Check complexity analysis to understand the Big-O estimation system.
4. Finish with the UI and template docs to understand how those traces turn into the teaching experience.
