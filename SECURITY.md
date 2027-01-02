# Security Policy

## How AlgoViz runs code

AlgoViz runs the code you give it, so isolation matters:

- **JavaScript** runs in a Web Worker, with a step limit and a time limit in your browser.
- **Python** runs in a Pyodide worker. Python can use JavaScript and network APIs available to the worker. Review code before running it and keep secrets out of the workbench.
- **Java** sends instrumented source and standard input to Compiler Explorer (Godbolt) when you run a program. Keep credentials, private code and personal data out of both fields.
- **C#** sends instrumented source and standard input to Compiler Explorer (Godbolt, .NET 10.0 CoreCLR) when you run a program. Keep credentials, private code and personal data out of both fields.
- **VS Code extension:** the webview has a strict content security policy. It only reads the file you ask it to visualize.

## Supported versions

| Component | Supported |
| --- | --- |
| Web app | Latest deployment |
| VS Code extension | Latest Marketplace release |

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.

Report it privately through GitHub: go to the [Security tab](https://github.com/Gangadhararao29/algoviz/security) and choose **Report a vulnerability**. Include:

- what the problem is, and where (web app, extension, or both)
- steps or code to reproduce it
- the impact you expect

You'll get a reply within a week. Once a fix ships, you'll be credited in the changelog unless you'd rather not be.
