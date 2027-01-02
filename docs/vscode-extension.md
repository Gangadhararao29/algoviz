# VS Code Extension

AlgoViz can be used directly inside your Visual Studio Code editor, providing a visualization experience right next to your codebase.

## Installation

1. Download [`algoviz-vscode-2.4.0.vsix`](https://github.com/Gangadhararao29/algoviz/releases/download/v2.4.0/algoviz-vscode-2.4.0.vsix) from the [AlgoViz v2.4.0 release](https://github.com/Gangadhararao29/algoviz/releases/tag/v2.4.0).
2. Install it in VS Code:
   - **UI:** Open the **Extensions** view (`Cmd+Shift+X` on Mac, `Ctrl+Shift+X` on Windows/Linux) → click the **`...`** menu → **Install from VSIX...** → select `algoviz-vscode-2.4.0.vsix`.
   - **CLI:** Run `code --install-extension algoviz-vscode-2.4.0.vsix`.

## Run a program

Open a JavaScript or C# file and press **Cmd+Option+V** on macOS or **Ctrl+Alt+V** on Windows and Linux. The sidebar shows diagrams, variables, call frames and output alongside the active editor. If the program reads input, supply it before running. Use the play button or step with **Cmd+Option+Arrow** or **Ctrl+Alt+Arrow**.

[Java 21](/visualizer/java/) and [Python](/visualizer/python/) are available only on the web.

## Execution

JavaScript uses a local web worker. C# is instrumented and executed locally using the installed .NET SDK, with a unique temporary project directory created and cleaned up for each run. **Important:** local C# execution is **not** a security sandbox. Timeouts and trace-step limits only bound duration and trace size; code runs as a local .NET process with the current user's filesystem, process, network, and environment permissions. Only run C# code you trust.

The extension also routes TypeScript and JSX files through the JavaScript engine. Language-specific syntax outside those engines may fail.
