<div align="center">

<img src="assets/homepage.png" alt="AlgoViz landing page: See how your code really works, next to a live fibonacci(6) call tree" width="100%" />

# AlgoViz

### Paste your JavaScript, Java, C# or Python. Watch it run, one line at a time.

Step through your own code in the browser and see every array, tree, graph, heap, stack and DP table change as it executes. No account, no install.

<p>
  <a href="https://github.com/Gangadhararao29/algoviz/stargazers"><img src="https://img.shields.io/github/stars/Gangadhararao29/algoviz?style=for-the-badge&color=facc15&labelColor=0f172a" alt="GitHub stars" /></a>
  <a href="https://github.com/Gangadhararao29/algoviz/releases/tag/v2.4.0"><img src="https://img.shields.io/badge/VS_Code-Extension_v2.4.0-3b82f6?style=for-the-badge&logo=visualstudiocode" alt="VS Code extension v2.4.0" /></a>
</p>
<p>
  <a href="https://github.com/Gangadhararao29/algoviz/actions/workflows/ci.yml"><img src="https://github.com/Gangadhararao29/algoviz/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/Gangadhararao29/algoviz/releases/tag/v2.4.0"><img src="https://img.shields.io/github/v/release/Gangadhararao29/algoviz?label=release" alt="Latest release" /></a>
  <a href="https://github.com/Gangadhararao29/algoviz/releases/download/v2.4.0/algoviz-vscode-2.4.0.vsix"><img src="https://img.shields.io/badge/download-.vsix-2563eb" alt="Download VSIX" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Gangadhararao29/algoviz" alt="MIT license" /></a>
</p>

<img src="assets/demo/workbench.gif" alt="Dijkstra running in the AlgoViz workbench: the graph lights up node by node while distances update under each node" width="100%" />

</div>

---

## Why AlgoViz

- **It runs your code, not canned animations.** Paste any algorithm and AlgoViz traces it, line by line, in a sandbox in your browser.
- **It figures out what to draw.** Arrays, strings, grids, linked lists, trees, tries, graphs, heaps, stacks, queues, hash maps and tables of structs are detected from the shape of your data.
- **It shows what each line touches.** The cells a line reads and writes are marked, so `dp[i][j] = max(dp[i-1][j], dp[i][j-1])` finally makes sense.
- **JavaScript, Java, C# and Python.** C# collections, dictionaries, arrays and your own classes all show up with real field names.

## See it in action

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/graph-dijkstra.png" alt="Dijkstra with each node's distance under it" />
      <p align="center"><strong>Graphs with live distances</strong><br />Weights, visited nodes, the current node, and what is still waiting in the queue.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/dp-lcs.png" alt="LCS DP table with read and written cells" />
      <p align="center"><strong>DP tables that explain themselves</strong><br />Rows and columns labelled with the strings; the written cell and the cells it reads are marked.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/tree-bst.png" alt="Binary search tree built by insert calls" />
      <p align="center"><strong>Trees that survive recursion</strong><br />The whole tree stays on screen while recursive calls work on a subtree.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/image-1.png" alt="Bubble sort with pointer tags and read cells" />
      <p align="center"><strong>Arrays, cell by cell</strong><br />Pointer tags come from the variables your code really uses as indexes.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/cpp-bellman-dark.png" alt="C++ Bellman-Ford with a vector of Edge structs shown as a table" />
      <p align="center"><strong>C++ structs as tables</strong><br /><code>vector&lt;Edge&gt;</code> shows <code>u</code>, <code>v</code> and <code>w</code> with their real names.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/image-3.png" alt="Call stack during a recursive depth-first search" />
      <p align="center"><strong>The call stack, frame by frame</strong><br />Every recursive call with its own local variables.</p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="assets/demo/fibonacci.gif" alt="The landing page runs fibonacci(6) and lights up its call tree" width="100%" />
  <p><em>The landing page runs <code>fibonacci(6)</code> live. Tap any node to jump to that call.</em></p>
</div>

## Works on your phone

<div align="center">
  <img src="assets/screenshots/phone.png" alt="AlgoViz on a phone: the landing page and the Fibonacci debugger" width="70%" />
</div>

## Features

| | |
|---|---|
| **Timeline** | Play, pause, step forward and back, scrub, and change speed. Set breakpoints by clicking the gutter. |
| **Data structures** | Array, string, grid, linked list, tree, trie, graph, heap, stack, queue, priority queue, hash map, table. |
| **Read / write marks** | The cells the current line reads (dashed) and writes (filled) are highlighted. |
| **Call stack** | Each frame with its own variables, so recursion is readable. |
| **Complexity** | Big-O estimates with a heatmap of the hottest lines. Estimates are guidance, not proofs. |
| **Language switcher** | Keep a local draft for each web language. Run prompts for detected input and reuses it until you switch programs. |
| **Call tree** | Follow recursion as it happens and select any recorded call to revisit it. |
| **Templates** | Press `Cmd/Ctrl + K` for 100+ ready-made algorithms in JavaScript, Java, C# and Python: sorting, DP, graphs, trees and more. |
| **Share and embed** | Share a link that carries your code, or embed the workbench with `?embed=true`. |
| **Annotations** | Pin notes to specific steps to build a walkthrough. |
| **VS Code** | A sidebar that highlights the running line in your own editor and asks for `Console.ReadLine()` / `prompt()` input. |

## Try it

**In VS Code:** download [algoviz-vscode-2.4.0.vsix](https://github.com/Gangadhararao29/algoviz/releases/download/v2.4.0/algoviz-vscode-2.4.0.vsix) from the [v2.4.0 release](https://github.com/Gangadhararao29/algoviz/releases/tag/v2.4.0), install it in VS Code (`code --install-extension algoviz-vscode-2.4.0.vsix`), open a `.cs` or `.js` file, and press **⌘⌥V** (Ctrl+Alt+V on Windows/Linux). The running line lights up in your editor, and the AlgoViz sidebar draws your data structures.

<div align="center">
  <img src="algoviz-extension/media/demo.gif" alt="AlgoViz in VS Code stepping through bubble sort" width="100%" />
</div>

**Locally:**

```bash
git clone https://github.com/Gangadhararao29/algoviz.git
cd algoviz
npm install
npm run dev
```

Then open `http://localhost:3000`.

**Checks and tests:**

```bash
npm run lint           # ESLint check
npm run typecheck      # TypeScript check (web app & backend)
npm run test:core      # Unit checks for timeline diffing, trace parsing, complexity & input detection
npm run test:fixtures  # Shared execution contract & trace fixture checks
npm run build          # Production build to dist/
```

Language tracer checks (run in CI):

```bash
npx tsx scripts/check-python-tracer.mts  # Pyodide runtime
npx tsx scripts/check-java-tracer.mts    # Requires JDK 21 (javac/java)
npx tsx scripts/check-csharp-tracer.mts  # Web Tree-sitter C# instrumenter check
npm run test:csharp-ext                  # Offline VS Code extension C# tracer (requires .NET SDK)
```

### Project structure

```text
algoviz/
├── App.tsx                       # App shell, routing, state & split-pane workbench
├── backend/
│   ├── analysis/complexity.ts    # AST/heuristic Big-O time & space estimator
│   ├── sandbox/runtime/          # JS worker, Pyodide, Java Godbolt, C# Godbolt, executionEngine contract
│   ├── sandbox/transpiler/       # Tree-sitter C# & Lezer Java instrumenters
│   └── tracer/instrumenter.ts    # Acorn JavaScript instrumenter
├── frontend/
│   ├── components/               # Editor, controls, panels, modals, landing page
│   │   ├── layout/               # WorkspaceHeader, WorkspaceEditor, WorkspaceVisualizer, LanguagePicker
│   │   └── visualizer/           # Structure classifier, code access parser & SVG/DOM diagrams
│   ├── hooks/                    # Execution engine, snapshots, annotations, SEO metadata
│   ├── templates/                # Built-in algorithm examples for JS, Java, C#, Python
│   └── utils/                    # Timeline diff engine, call tree builder, state inspection, metrics, stdin detection
├── tests/trace-fixtures/         # Shared execution trace fixtures and schema assertions
├── scripts/                      # CI verification scripts (core utils, fixtures, Python/Java/C# tracers)
├── algoviz-extension/            # VS Code extension (esbuild + Vite webview + offline local dotnet C#)
└── docs/                         # In-depth user and architecture documentation
```

## How it works

```mermaid
graph LR
    A[Your code] --> B{Language}
    B -->|JavaScript| C[Acorn instrumenter + Web Worker]
    B -->|Python| P[Pyodide + Python tracing in a Web Worker]
    B -->|Java| J[Lezer instrumentation + OpenJDK 21 on Godbolt]
    J --> E
    B -->|C#| D[Tree-sitter instrumenter + .NET 10.0 on Godbolt]
    C --> E[Step timeline]
    D --> E
    E --> F[Structure detector]
    F --> G[Diagrams, call stack, complexity]
```

Your code is instrumented to record variable and stack snapshots, run in a sandbox, and replayed as a timeline. A detector then decides, for each variable, which single diagram fits its shape.

- **Frontend:** React 19, Vite, Monaco Editor, Tailwind CSS, Framer Motion, GSAP and WebGL on the landing page.
- **JavaScript:** Acorn instrumentation, run in a Web Worker with a step limit.
- **Python (web only)** runs locally in a Pyodide worker. Start with one of 28 examples. The first run downloads the runtime.
- **Java (web only):** Open **Main.java** and run a single file with a main method. Run sends code and standard input to Godbolt. Avoid sensitive data.
- **C# (web only):** Open **Program.cs** and run a single file with top-level statements or a `Main` method. Run sends code and standard input to Godbolt (.NET 10.0 CoreCLR). Avoid sensitive data.

## Documentation

- [Introduction](docs/introduction.md)
- [Setup guide](docs/setup-guide.md)
- [Features and UI](docs/features-and-ui.md)
- [Python engine and examples](docs/python-engine.md)
- [Java engine and standard input](docs/java-engine.md)
- [C# engine](docs/csharp-engine.md)
- [Instrumentation sandbox](docs/instrumentation-sandbox.md)
- [Complexity analysis](docs/complexity-analysis.md)
- [Templates and palette](docs/templates-and-palette.md)
- [Architecture](docs/architecture.md)
- [VS Code extension](docs/vscode-extension.md)

## Contributing

Bug reports, ideas and pull requests are welcome. If a data structure shows up wrong, please [open an issue](https://github.com/Gangadhararao29/algoviz/issues/new/choose) with the code you ran; those reports are the fastest way to make detection better.

Read the [contributing guide](CONTRIBUTING.md) for setup, the project layout and the checks to run. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). To report a security problem, see [SECURITY.md](SECURITY.md).

What changed and when: [CHANGELOG.md](CHANGELOG.md).

## Support

AlgoViz is free and open source. If it helped you learn, teach or pass an interview, a ⭐ on this repo helps more people find it.

## License

[MIT](LICENSE) — Teaching with AlgoViz? See [CITATION.cff](CITATION.cff) for how to cite it.

<div align="center">
  <br />
  Repository: <a href="https://github.com/Gangadhararao29/algoviz"><strong>Gangadhararao29/algoviz</strong></a>
</div>
