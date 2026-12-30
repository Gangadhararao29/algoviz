/**
 * Tree-sitter parser initialization and C# parsing.
 *
 * Uses a singleton pattern so the WASM runtime is loaded once,
 * then `parseCSharp()` is synchronous and fast on every subsequent call.
 *
 * Required files in /public:
 *   - /tree-sitter.wasm         (Tree-sitter runtime)
 *   - /tree-sitter-csharp.wasm  (C# grammar)
 */

import { Parser, Language, Tree } from 'web-tree-sitter';

let parserInstance: Parser | null = null;
let csharpLanguage: Language | null = null;
let initPromise: Promise<void> | null = null;

/**
 * Initialize the Tree-sitter parser with the C# grammar.
 * Safe to call multiple times — subsequent calls return the cached promise.
 * Must be called (and awaited) before `parseCSharp()`.
 */
export async function initParser(): Promise<void> {
  if (parserInstance && csharpLanguage) return;

  if (!initPromise) {
    initPromise = doInit();
  }

  return initPromise;
}

/**
 * Silently pre-warm the Tree-sitter WASM engine in the background.
 */
export function prewarmWasmEngines(): void {
  if (typeof window === 'undefined') return;
  initParser().catch(() => {
    // Non-fatal: will retry on explicit run.
  });
}

/**
 * Check if the parser is already initialized and ready for synchronous parsing.
 */
export function isParserReady(): boolean {
  return parserInstance !== null && csharpLanguage !== null;
}

/**
 * Parse a C# source string into a Tree-sitter syntax tree.
 * Throws if `initParser()` hasn't completed yet.
 */
export function parseCSharp(code: string): Tree {
  if (!parserInstance || !csharpLanguage) {
    throw new Error('Tree-sitter parser not initialized. Call initParser() first.');
  }
  return parserInstance.parse(code);
}

/**
 * Get the loaded C# Language instance (useful for queries).
 */
export function getCSharpLanguage(): Language {
  if (!csharpLanguage) {
    throw new Error('C# language not loaded. Call initParser() first.');
  }
  return csharpLanguage;
}

/**
 * Dispose of the parser resources. Call if you need to tear down completely.
 */
export function disposeParser(): void {
  if (parserInstance) {
    parserInstance.delete();
    parserInstance = null;
  }
  csharpLanguage = null;
  initPromise = null;
}

async function doInit(): Promise<void> {
  try {
    const isNode =
      typeof process !== 'undefined' && process.versions != null && process.versions.node != null;

    const resolveWasmPath = (filename: string): string => {
      if (isNode) {
        // @ts-ignore — process.cwd() is Node-only
        return `${process.cwd()}/public/${filename}`;
      }
      return `/${filename}`;
    };

    await Parser.init({
      locateFile(scriptName: string) {
        return resolveWasmPath(scriptName);
      },
    });

    parserInstance = new Parser();
    csharpLanguage = await Language.load(resolveWasmPath('tree-sitter-csharp.wasm'));
    parserInstance.setLanguage(csharpLanguage);
  } catch (error) {
    initPromise = null;
    parserInstance = null;
    csharpLanguage = null;
    throw new Error(
      `Failed to initialize Tree-sitter C# parser: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}
