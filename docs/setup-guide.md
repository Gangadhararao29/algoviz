# Setup & Installation Guide

## Prerequisites

- [Node.js](https://nodejs.org/) 18 or later
- A modern browser (Chrome, Firefox, Edge, Safari)
- Internet access is required for Java and C# execution via Godbolt.

## Quick Start

```bash
# Clone the repository
git clone https://github.com/Gangadhararao29/algoviz.git
cd algoviz

# Install dependencies
npm install

# Start the development server
npm run dev
```

The app runs at `http://localhost:3000`.

## Production Build

```bash
# Build static site
npm run build

# Preview production build locally
npm run preview
```

## Environment

No environment variables or API keys are required. Java 21 and C# (.NET 10.0 CoreCLR) compile and run on Godbolt's public API.

## WASM Files

AlgoViz ships two WASM files in the `public/` directory for Tree-sitter C# parsing:

- `tree-sitter.wasm` — Tree-sitter runtime
- `tree-sitter-csharp.wasm` — C# grammar

These are loaded automatically on first use. No setup needed.

## Offline Mode

If you're working without internet access:

- **Python** runs locally with Pyodide from npm. Deploy the generated `python-runtime/` directory alongside the site. Run `npx tsx scripts/check-python-tracer.mts` to test the examples.
- **Java**: Open `/visualizer/java/` with network access to Godbolt. No browser-side JDK or API key is needed. To run the local regression checks, install JDK 21 or newer and run `npx tsx scripts/check-java-tracer.mts`.
- **C#**: Open `/visualizer/csharp/` with network access to Godbolt. Run `npx tsx scripts/check-csharp-tracer.mts` to verify instrumentation on the templates.
- **JavaScript**: Works fully offline (all execution happens in-browser).

## Type Checking

```bash
npx tsc --noEmit
```

This validates all TypeScript without emitting files.

## Project Structure

See [Architecture Reference](architecture.md) for the full project tree and module breakdown.
