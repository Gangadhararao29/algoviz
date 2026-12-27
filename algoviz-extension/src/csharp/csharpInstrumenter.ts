import { csharpTrace } from './csharpTrace';

/**
 * Lightweight, zero-dependency C# source-to-source instrumenter.
 *
 * Preserves every original line break so compiler diagnostics and StackTrace line
 * numbers stay aligned with the user's file, and injects `__AlgoViz.Step(line, entry, ...)`
 * calls after simple statements inside method bodies while tracking initialized locals.
 */

const KEYWORDS = new Set([
  'if', 'else', 'for', 'foreach', 'while', 'do', 'switch', 'case', 'default',
  'try', 'catch', 'finally', 'using', 'lock', 'return', 'throw', 'break',
  'continue', 'yield', 'new', 'typeof', 'sizeof', 'nameof', 'await', 'var',
  'class', 'struct', 'interface', 'enum', 'record', 'namespace', 'public',
  'private', 'protected', 'internal', 'static', 'readonly', 'const', 'override',
  'virtual', 'abstract', 'sealed', 'partial', 'async', 'unsafe', 'extern',
  'void', 'int', 'long', 'short', 'byte', 'sbyte', 'uint', 'ulong', 'ushort',
  'float', 'double', 'decimal', 'bool', 'char', 'string', 'object', 'dynamic',
  'true', 'false', 'null', 'this', 'base', 'in', 'out', 'ref', 'params', 'is', 'as',
]);

interface MethodMatch {
  bodyStart: number; // index of '{'
  bodyEnd: number;   // index of matching '}'
  params: string[];
}

/** Replace comments and string/char literals with spaces while keeping newlines intact. */
function maskNonCode(source: string): string {
  const chars = source.split('');
  let i = 0;
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) {
      if (chars[k] !== '\n' && chars[k] !== '\r') chars[k] = ' ';
    }
  };
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    // Line comment
    if (ch === '/' && next === '/') {
      const start = i;
      i += 2;
      while (i < source.length && source[i] !== '\n') i++;
      blank(start, i);
      continue;
    }
    // Block comment
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i + 1 < source.length && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i = Math.min(source.length, i + 2);
      blank(start, i);
      continue;
    }
    // Raw string literals: """...""" or $"""...""" / $$"""..."""
    if (ch === '"' || ch === '$') {
      let dollars = 0;
      while (source[i + dollars] === '$') dollars++;
      let quotes = 0;
      while (source[i + dollars + quotes] === '"') quotes++;
      if (quotes >= 3) {
        const start = i;
        i += dollars + quotes;
        while (i < source.length) {
          if (source[i] === '"') {
            let run = 0;
            while (source[i + run] === '"') run++;
            if (run >= quotes) {
              i += run;
              break;
            }
            i += run;
            continue;
          }
          i++;
        }
        blank(start, i);
        continue;
      }
    }
    // Verbatim string @"..." or $@"..."
    if ((ch === '@' && next === '"') || (ch === '$' && next === '@' && source[i + 2] === '"') || (ch === '@' && next === '$' && source[i + 2] === '"')) {
      const start = i;
      i += ch === '@' && next === '"' ? 2 : 3;
      while (i < source.length) {
        if (source[i] === '"') {
          if (source[i + 1] === '"') {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      blank(start, i);
      continue;
    }
    // Normal / interpolated string
    if (ch === '"') {
      const start = i;
      i++;
      while (i < source.length) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === '"') {
          i++;
          break;
        }
        i++;
      }
      blank(start, i);
      continue;
    }
    // Char literal
    if (ch === '\'') {
      const start = i;
      i++;
      while (i < source.length) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === '\'') {
          i++;
          break;
        }
        i++;
      }
      blank(start, i);
      continue;
    }
    i++;
  }
  return chars.join('');
}

function findMatchingBrace(masked: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < masked.length; i++) {
    if (masked[i] === '{') depth++;
    else if (masked[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (source[i] === '\n') line++;
  }
  return line;
}

function extractParamNames(paramList: string): string[] {
  const names: string[] = [];
  if (!paramList.trim()) return names;
  let angleDepth = 0;
  let parenDepth = 0;
  let current = '';
  const parts: string[] = [];
  for (let i = 0; i < paramList.length; i++) {
    const ch = paramList[i];
    if (ch === '<') angleDepth++;
    else if (ch === '>') angleDepth = Math.max(0, angleDepth - 1);
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === ',' && angleDepth === 0 && parenDepth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current);

  for (const part of parts) {
    // Strip default value `= ...`
    const noDefault = part.split('=')[0].trim();
    // Skip `out` parameters because they aren't definitely assigned on method entry.
    if (/\bout\b/.test(noDefault)) continue;
    const match = noDefault.match(/([A-Za-z_]\w*)\s*$/);
    if (match && !KEYWORDS.has(match[1])) {
      names.push(match[1]);
    }
  }
  return names;
}

interface Edit {
  index: number;
  end?: number;
  text: string;
}

function findMatchingParen(masked: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < masked.length; i++) {
    if (masked[i] === '(') depth++;
    else if (masked[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMethods(masked: string): MethodMatch[] {
  const methods: MethodMatch[] = [];
  // Matches method headers ending in `(...) {` including generic `where` constraints.
  const headerRe = /\b([A-Za-z_]\w*)\s*(?:<[^;{}=]+>)?\s*\(([^;{}()]*)\)(?:\s+where\s+[^{;]+)?\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = headerRe.exec(masked)) !== null) {
    const name = match[1];
    if (KEYWORDS.has(name)) continue;
    const openBrace = match.index + match[0].length - 1;
    // Skip `catch (...) {` or `new Foo(...) {` object initializers
    const prefix = masked.slice(Math.max(0, match.index - 20), match.index);
    if (/\bnew\s+$/.test(prefix)) continue;
    const bodyEnd = findMatchingBrace(masked, openBrace);
    if (bodyEnd < 0) continue;
    methods.push({
      bodyStart: openBrace,
      bodyEnd,
      params: extractParamNames(match[2]),
    });
  }
  return methods;
}

/**
 * Find expression-bodied methods such as:
 *   static int Add(int a, int b) => a + b;
 *   public T Echo<T>(T x) where T : notnull => x;
 * Skips lambdas, properties, indexers, and switch arms.
 */
function findExpressionBodiedMethods(source: string, masked: string, edits: Edit[]): void {
  const exprHeaderRe = /(?:^|[\n\r;{}])\s*((?:(?:public|private|protected|internal|static|virtual|override|abstract|sealed|new|async|partial|unsafe|extern)\s+)*)(?:([A-Za-z_][\w.]*(?:<[^;{}=]+>)?(?:\[\s*,*\s*\])?\??)\s+)?([A-Za-z_]\w*)\s*(?:<[^;{}=]+>)?\s*\(([^;{}()]*)\)(?:\s+where\s+[^;={}]+)?\s*=>/g;
  let match: RegExpExecArray | null;
  while ((match = exprHeaderRe.exec(masked)) !== null) {
    const modifiers = match[1] ?? '';
    const returnType = (match[2] ?? '').trim();
    const name = match[3];
    const paramList = match[4];
    if (KEYWORDS.has(name)) continue;
    // Must have either a return type or a method modifier so we never match a lambda or call.
    if (!returnType && !modifiers.trim()) continue;
    // Skip `return Foo(...) => ...` or `var f = ...` style matches.
    if (returnType === 'return' || returnType === 'var' || returnType === 'new' || returnType === 'throw' || returnType === 'yield') continue;

    const arrowIndex = match.index + match[0].length - 2;
    // Find the terminating ';' at paren/brace/bracket depth 0.
    let parenDepth = 0;
    let braceDepth = 0;
    let bracketDepth = 0;
    let semiIndex = -1;
    for (let i = arrowIndex + 2; i < masked.length; i++) {
      const ch = masked[i];
      if (ch === '(') parenDepth++;
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
      else if (ch === '{') braceDepth++;
      else if (ch === '}') {
        if (braceDepth === 0) break;
        braceDepth--;
      } else if (ch === '[') bracketDepth++;
      else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
      else if (ch === ';' && parenDepth === 0 && braceDepth === 0 && bracketDepth === 0) {
        semiIndex = i;
        break;
      }
    }
    if (semiIndex < 0) continue;

    const params = extractParamNames(paramList);
    const line = lineAt(source, arrowIndex);
    const isVoid = !returnType || returnType === 'void' || (/\basync\b/.test(modifiers) && returnType === 'Task');
    const returnPrefix = isVoid ? '' : ' return ';
    edits.push({ index: arrowIndex, end: arrowIndex + 2, text: `{${probe(line, params, true)}${returnPrefix}` });
    edits.push({ index: semiIndex, end: semiIndex + 1, text: ';}' });
  }
}

function extractInitializedLocals(statement: string): string[] {
  // Strip any leading preprocessor directives (e.g. `#line 1 "Program.cs"`) before matching declarations.
  const trimmed = statement.replace(/^(?:\s*#[^\r\n]*\r?\n)+/, '').trim();
  if (!trimmed || /^(return|throw|break|continue|await|yield|Console\.|__AlgoViz)/.test(trimmed)) {
    return [];
  }
  // Matches `var x = ...`, `int x = ...`, `List<int> nums = ...`, `int[] arr = ...`
  const declRe = /^(?:(?:const|ref|readonly)\s+)?(?:[A-Za-z_][\w.]*(?:<[^>]+>)?(?:\[\s*,*\s*\])?\??)\s+([A-Za-z_]\w*)\s*=(?!=)/;
  const m = trimmed.match(declRe);
  if (m && !KEYWORDS.has(m[1])) return [m[1]];
  return [];
}

function probe(line: number, names: string[], entry = false): string {
  const unique = [...new Set(names)].filter((n) => /^[A-Za-z_]\w*$/.test(n) && !KEYWORDS.has(n));
  const args = unique.map((n) => `,"${n}",${n}`).join('');
  return `__AlgoViz.Step(${line},${entry ? 1 : 0}${args});`;
}

function extractLoopVars(header: string): string[] {
  const vars: string[] = [];
  const forMatch = header.match(/^for\s*\(([^;]*);/);
  if (forMatch) vars.push(...extractInitializedLocals(forMatch[1]));
  const foreachMatch = header.match(/^foreach\s*\([^)]*\b([A-Za-z_]\w*)\s+in\b/);
  if (foreachMatch && !KEYWORDS.has(foreachMatch[1])) vars.push(foreachMatch[1]);
  return vars;
}

function instrumentBracelessLoop(
  source: string,
  masked: string,
  absStart: number,
  semiIndex: number,
  scope: string[],
  edits: Edit[],
): boolean {
  const full = masked.slice(absStart, semiIndex);
  const kwMatch = full.match(/^(for|foreach|while)\s*\(/);
  if (!kwMatch) return false;

  const openParen = masked.indexOf('(', absStart);
  if (openParen < 0 || openParen >= semiIndex) return false;
  const closeParen = findMatchingParen(masked, openParen);
  if (closeParen < 0 || closeParen >= semiIndex) return false;

  const header = masked.slice(absStart, closeParen + 1).trim();
  const innerScope = [...scope, ...extractLoopVars(header)];
  const bodySlice = masked.slice(closeParen + 1, semiIndex);
  const bodyNonWs = bodySlice.search(/\S/);
  const bodyStart = bodyNonWs >= 0 ? closeParen + 1 + bodyNonWs : closeParen + 1;
  const bodyLine = lineAt(source, bodyStart);

  // If the body itself is another braceless loop, wrap both layers so every inner iteration is traced.
  if (bodyNonWs >= 0 && /^(for|foreach|while)\s*\(/.test(bodySlice.slice(bodyNonWs))) {
    edits.push({ index: bodyStart, text: '{' });
    // Push the outer closing brace first so stable sort applies it before the inner probe + brace.
    edits.push({ index: semiIndex + 1, text: '}' });
    instrumentBracelessLoop(source, masked, bodyStart, semiIndex, innerScope, edits);
    return true;
  }

  const bodyText = bodySlice.trim();
  if (/^(return|throw|break|continue|yield|goto)\b/.test(bodyText)) {
    edits.push({ index: bodyStart, text: `{${probe(bodyLine, innerScope)}` });
    edits.push({ index: semiIndex + 1, text: '}' });
  } else {
    edits.push({ index: bodyStart, text: '{' });
    edits.push({ index: semiIndex + 1, text: `${probe(bodyLine, innerScope)}}` });
  }
  return true;
}

function instrumentSwitchBlock(
  source: string,
  masked: string,
  openBrace: number,
  closeBrace: number,
  outerScope: string[],
  edits: Edit[],
  methodBodies: Set<number>,
): void {
  // Track per-case locals so a probe never references a variable declared in a sibling case arm.
  let caseScope = [...outerScope];
  let inCaseBody = false;
  let i = openBrace + 1;
  let stmtStart = i;
  let parenDepth = 0;

  while (i < closeBrace) {
    const ch = masked[i];
    if (ch === '(') {
      parenDepth++;
      i++;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      i++;
      continue;
    }
    if (ch === ':' && parenDepth === 0) {
      const before = masked.slice(stmtStart, i).trim();
      if (/^(?:case\b|default\s*$)/.test(before)) {
        // Only reset scope if entering a new case body (keeps stacked `case A: case B:` sharing).
        if (inCaseBody) caseScope = [...outerScope];
        inCaseBody = false;
        stmtStart = i + 1;
        i++;
        continue;
      }
    }
    if (ch === '{' && parenDepth === 0) {
      const innerEnd = findMatchingBrace(masked, i);
      if (innerEnd < 0 || innerEnd > closeBrace) break;
      if (methodBodies.has(i)) {
        i = innerEnd + 1;
        stmtStart = i;
        continue;
      }
      const header = masked.slice(stmtStart, i).trim();
      if (inCaseBody && !/=$|=\s*new\b/.test(header)) {
        instrumentBlock(source, masked, i, innerEnd, caseScope, edits, false, methodBodies);
        i = innerEnd + 1;
        stmtStart = i;
        continue;
      }
      if (/^switch\s*\(/.test(header)) {
        instrumentSwitchBlock(source, masked, i, innerEnd, caseScope, edits, methodBodies);
        i = innerEnd + 1;
        stmtStart = i;
        continue;
      }
      if (!/=$|=\s*new\b/.test(header)) {
        inCaseBody = true;
        instrumentBlock(source, masked, i, innerEnd, caseScope, edits, false, methodBodies);
        i = innerEnd + 1;
        stmtStart = i;
        continue;
      }
      i = innerEnd + 1;
      continue;
    }
    if (ch === ';' && parenDepth === 0) {
      const rawStmt = masked.slice(stmtStart, i);
      const stmt = rawStmt.trim();
      const stmtNonWs = rawStmt.search(/\S/);
      if (stmt.length > 0 && stmtNonWs >= 0) {
        inCaseBody = true;
        const absStart = stmtStart + stmtNonWs;
        const line = lineAt(source, absStart);
        if (/^(return|throw|break|continue|yield|goto)\b/.test(stmt)) {
          edits.push({ index: absStart, text: probe(line, caseScope) });
        } else if (!/^(using|case|default)\b/.test(stmt)) {
          if (!instrumentBracelessLoop(source, masked, absStart, i, caseScope, edits)) {
            caseScope.push(...extractInitializedLocals(stmt));
            edits.push({ index: i + 1, text: probe(line, caseScope) });
          }
        }
      }
      stmtStart = i + 1;
    }
    i++;
  }
}

function instrumentBlock(
  source: string,
  masked: string,
  openBrace: number,
  closeBrace: number,
  outerScope: string[],
  edits: Edit[],
  isMethodEntry: boolean,
  methodBodies: Set<number>,
): void {
  const scope = [...outerScope];
  const entryLine = lineAt(source, openBrace + 1);
  if (isMethodEntry) {
    edits.push({ index: openBrace + 1, text: probe(entryLine, scope, true) });
  }

  let i = openBrace + 1;
  let stmtStart = i;
  let parenDepth = 0;

  while (i < closeBrace) {
    const ch = masked[i];
    if (ch === '(') {
      parenDepth++;
      i++;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      i++;
      continue;
    }
    if (ch === '{' && parenDepth === 0) {
      const innerEnd = findMatchingBrace(masked, i);
      if (innerEnd < 0 || innerEnd > closeBrace) break;
      // Local functions are discovered as separate methods and instrumented once in the outer loop.
      if (methodBodies.has(i)) {
        i = innerEnd + 1;
        stmtStart = i;
        continue;
      }
      const header = masked.slice(stmtStart, i).trim();
      const innerScope = [...scope, ...extractLoopVars(header)];
      const catchMatch = header.match(/^catch\s*\([^)]*\b([A-Za-z_]\w*)\s*\)$/);
      if (catchMatch && !KEYWORDS.has(catchMatch[1])) innerScope.push(catchMatch[1]);

      // Skip property/object/array initializer blocks (`= { ... }` or `= new ... { ... }`).
      if (/^switch\s*\(/.test(header)) {
        instrumentSwitchBlock(source, masked, i, innerEnd, scope, edits, methodBodies);
        i = innerEnd + 1;
        stmtStart = i;
        continue;
      }
      if (!/=$|=\s*new\b/.test(header) && !/\bswitch\b$/.test(header)) {
        const loopLine = lineAt(source, stmtStart + header.search(/\S|$/));
        if (/^(for|foreach|while|do)\b/.test(header)) {
          edits.push({ index: i + 1, text: probe(loopLine, innerScope) });
        }
        instrumentBlock(source, masked, i, innerEnd, innerScope, edits, false, methodBodies);
        i = innerEnd + 1;
        stmtStart = i;
        continue;
      }
      // Keep stmtStart so the declaration/statement finishes at its trailing ';'.
      i = innerEnd + 1;
      continue;
    }
    if (ch === ';' && parenDepth === 0) {
      const stmt = masked.slice(stmtStart, i).trim();
      const stmtNonWs = masked.slice(stmtStart, i).search(/\S/);
      if (stmt.length > 0 && stmtNonWs >= 0) {
        const absStart = stmtStart + stmtNonWs;
        const line = lineAt(source, absStart);
        if (/^(return|throw|break|continue|yield|goto)\b/.test(stmt)) {
          edits.push({ index: absStart, text: probe(line, scope) });
        } else if (!/^(using|case|default)\b/.test(stmt)) {
          if (!instrumentBracelessLoop(source, masked, absStart, i, scope, edits)) {
            scope.push(...extractInitializedLocals(stmt));
            edits.push({ index: i + 1, text: probe(line, scope) });
          }
        }
      }
      stmtStart = i + 1;
    }
    i++;
  }
}

export type CSharpFileKind = 'main' | 'top-level' | 'aspnet-api' | 'library';

/**
 * Classify a C# file before instrumentation so enterprise ASP.NET Core controllers
 * and class-library files get a clear explanation instead of a cryptic CS5001 error.
 */
export function detectCSharpFileKind(source: string): CSharpFileKind {
  const masked = maskNonCode(source);
  if (/\b(?:static\s+)?(?:async\s+)?(?:void|int|Task(?:<int>)?)\s+Main\s*\(/.test(masked)) {
    return 'main';
  }
  if (
    /\busing\s+Microsoft\.AspNetCore\b/.test(source) ||
    /\[\s*ApiController\s*\]/.test(masked) ||
    /:\s*(?:ControllerBase|Controller|PageModel|Hub|BackgroundService)\b/.test(masked) ||
    /\b(?:IActionResult|ActionResult<|WebApplication\.CreateBuilder|DbContext)\b/.test(masked)
  ) {
    return 'aspnet-api';
  }
  // Look for top-level executable statements outside class/struct/record/interface/enum/namespace blocks.
  const stripped = masked
    .replace(/\b(?:global\s+)?using\s+[^;]+;/g, ' ')
    .replace(/\bnamespace\s+[\w.]+\s*;/g, ' ')
    .trim();
  if (!stripped) return 'library';
  if (/^(?:public|internal|private|protected|abstract|sealed|static|partial|\[[\s\S]*?\])*\s*(?:class|struct|record|interface|enum|namespace)\b/.test(stripped)) {
    return 'library';
  }
  return 'top-level';
}

export function instrumentCSharp(source: string, maxSteps = 2000, fileName = 'Program.cs'): string {
  const kind = detectCSharpFileKind(source);
  let workingSource = source;

  // Wrap top-level statements inside a synthetic Main method so they can be traced with line info.
  if (kind === 'top-level') {
    const lines = source.split(/\r?\n/);
    const usings: string[] = [];
    const body: string[] = [];
    let inHeader = true;
    for (const line of lines) {
      if (inHeader && (/^\s*(?:global\s+)?using\s+[^;]+;\s*$/.test(line) || /^\s*$/.test(line) || /^\s*\/\//.test(line))) {
        usings.push(line);
      } else {
        inHeader = false;
        body.push(line);
      }
    }
    const header = usings.length ? usings.join('\n') + '\n' : '';
    const lineOffset = usings.length + 1;
    workingSource = `${header}internal static class __AlgoVizEntry { static void Main(string[] args) {\n#line ${lineOffset} "${fileName}"\n${body.join('\n')}\n} }`;
  }

  const masked = maskNonCode(workingSource);
  const methods = findMethods(masked);
  const methodBodies = new Set(methods.map((m) => m.bodyStart));
  const edits: Edit[] = [];

  for (const method of methods) {
    instrumentBlock(workingSource, masked, method.bodyStart, method.bodyEnd, method.params, edits, true, methodBodies);
  }
  findExpressionBodiedMethods(workingSource, masked, edits);

  // Apply edits from end to start so earlier offsets remain valid.
  edits.sort((a, b) => b.index - a.index);
  let instrumented = workingSource;
  for (const edit of edits) {
    instrumented = instrumented.slice(0, edit.index) + edit.text + instrumented.slice(edit.end ?? edit.index);
  }

  return `#line 1 "${fileName}"\n${instrumented}\n${csharpTrace(Math.min(5000, Math.max(1, Math.trunc(maxSteps))), fileName)}`;
}
