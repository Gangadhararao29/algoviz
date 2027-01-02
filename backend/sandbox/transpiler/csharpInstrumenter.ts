import type { Node, Parser } from 'web-tree-sitter';
import { initParser, parseCSharp } from './parser';
import { csharpTrace } from './csharpTrace';

const SKIP_TYPE_MODS = new Set(['ref', 'out', 'in', 'params', 'const']);
const UNBOXABLE_TYPE_RE = /\b(?:System\.)?(?:ReadOnly)?Span\s*<|\*|\bTypedReference\b|\bArgIterator\b|\bRuntimeArgumentHandle\b/;

function isUncapturableType(typeNode: Node | null): boolean {
  if (!typeNode) return false;
  return typeNode.type === 'pointer_type' || UNBOXABLE_TYPE_RE.test(typeNode.text);
}

function getDeclaratorNames(declNode: Node | null, initializedOnly: boolean): string[] {
  if (!declNode) return [];
  if (isUncapturableType(declNode.childForFieldName('type'))) return [];
  const names: string[] = [];
  for (let i = 0; i < declNode.childCount; i++) {
    const child = declNode.child(i);
    if (!child || child.type !== 'variable_declarator') continue;
    const hasInit = child.children.some((c) => c.type === '=');
    if (initializedOnly && !hasInit) continue;
    const id = child.childForFieldName('name') ?? child.children.find((c) => c.type === 'identifier');
    if (id && !id.text.startsWith('__')) names.push(id.text);
  }
  return names;
}

function getParamNames(paramList: Node | null): string[] {
  if (!paramList) return [];
  const names: string[] = [];
  for (let i = 0; i < paramList.childCount; i++) {
    const p = paramList.child(i);
    if (!p || p.type !== 'parameter') continue;
    // Skip `out` parameters (unassigned on entry) and ref-struct / pointer parameters (cannot box to object).
    const isOut = p.children.some((c) => c.type === 'modifier' && c.text === 'out');
    if (isOut || isUncapturableType(p.childForFieldName('type'))) continue;
    const id = p.childForFieldName('name') ?? p.children.filter((c) => c.type === 'identifier').pop();
    if (id && !id.text.startsWith('__')) names.push(id.text);
  }
  return names;
}

function isStaticMember(node: Node): boolean {
  return node.children.some((c) => c.type === 'modifier' && c.text === 'static');
}

function isConstField(node: Node): boolean {
  return node.children.some((c) => c.type === 'modifier' && c.text === 'const');
}

function hasSkipLocalModifier(stmt: Node): boolean {
  return stmt.children.some((c) => SKIP_TYPE_MODS.has(c.text));
}

function getEnclosingStaticFields(methodNode: Node): string[] {
  const declList = methodNode.parent;
  if (!declList || declList.type !== 'declaration_list') return [];
  const names: string[] = [];
  for (let i = 0; i < declList.childCount; i++) {
    const member = declList.child(i);
    if (!member || member.type !== 'field_declaration') continue;
    if (!isStaticMember(member) && !isConstField(member)) continue;
    const varDecl = member.children.find((c) => c.type === 'variable_declaration');
    names.push(...getDeclaratorNames(varDecl ?? null, false));
  }
  return names;
}

function getSimpleAssignedIdentifier(stmt: Node): string | null {
  if (stmt.type !== 'expression_statement') return null;
  const expr = stmt.namedChildren[0];
  if (!expr || expr.type !== 'assignment_expression') return null;
  const op = expr.childForFieldName('operator') ?? expr.children.find((c) => c.text === '=');
  if (!op || op.text !== '=') return null;
  const left = expr.childForFieldName('left') ?? expr.namedChildren[0];
  return left && left.type === 'identifier' ? left.text : null;
}

export function instrumentCSharpWithParser(
  parser: Parser,
  source: string,
  maxSteps = 2000,
  capture = true,
): string {
  const tree = parser.parse(source);
  if (!tree) throw new Error('Failed to parse C# source.');
  try {
    return instrumentRoot(tree.rootNode, source, maxSteps, capture);
  } finally {
    tree.delete();
  }
}

export async function instrumentCSharp(
  source: string,
  maxSteps = 2000,
  capture = true,
): Promise<string> {
  await initParser();
  const tree = parseCSharp(source);
  return instrumentRoot(tree.rootNode, source, maxSteps, capture);
}

function instrumentRoot(
  root: Node,
  source: string,
  maxSteps: number,
  capture: boolean,
): string {

  const edits = new Map<number, string[]>();
  let frameId = 0;
  const insert = (at: number, value: string) => {
    const existing = edits.get(at) ?? [];
    existing.push(value);
    edits.set(at, existing);
  };

  const probe = (line: number, method: string, names: string[], entry = false): string => {
    const unique = [...new Set(names)].filter((n) => n && !n.startsWith('__'));
    const args = capture
      ? unique.map((n) => `,${JSON.stringify(n)},(object?)${n}`).join('')
      : '';
    return `__AlgoViz.Step(${line},${JSON.stringify(method)},${entry ? 1 : 0}${args});`;
  };

  const lineOf = (node: Node) => node.startPosition.row + 1;

  function walkStatements(statements: Node[], scope: string[], method: string) {
    const local = [...scope];
    const uninitialized = new Set<string>();
    let lastProbedLine: number | null = null;

    for (const stmt of statements) {
      if (stmt.type === 'comment' || !stmt.isNamed) continue;

      if (stmt.type === 'local_function_statement') {
        visitCallable(stmt);
        lastProbedLine = null;
        continue;
      }

      if (
        stmt.type === 'return_statement' ||
        stmt.type === 'throw_statement' ||
        stmt.type === 'break_statement' ||
        stmt.type === 'continue_statement'
      ) {
        const line = lineOf(stmt);
        if (lastProbedLine !== line) {
          insert(stmt.startIndex, probe(line, method, local));
          lastProbedLine = line;
        }
        continue;
      }

      if (stmt.type === 'local_declaration_statement') {
        const varDecl = stmt.children.find((c) => c.type === 'variable_declaration');
        const skip = hasSkipLocalModifier(stmt);
        if (!skip && varDecl) {
          const initNames = getDeclaratorNames(varDecl, true);
          const allNames = getDeclaratorNames(varDecl, false);
          for (const n of allNames) {
            if (!initNames.includes(n)) uninitialized.add(n);
          }
          for (const n of initNames) {
            uninitialized.delete(n);
            if (!local.includes(n)) local.push(n);
          }
          const line = lineOf(stmt);
          insert(stmt.endIndex, probe(line, method, local));
          lastProbedLine = line;
        }
        continue;
      }

      if (stmt.type === 'expression_statement') {
        const assigned = getSimpleAssignedIdentifier(stmt);
        if (assigned && uninitialized.has(assigned)) {
          uninitialized.delete(assigned);
          if (!local.includes(assigned)) local.push(assigned);
        }
        const line = lineOf(stmt);
        insert(stmt.endIndex, probe(line, method, local));
        lastProbedLine = line;
        continue;
      }

      walkControlNode(stmt, local, method);
      lastProbedLine = null;
    }
  }

  function walkBlock(block: Node, scope: string[], method: string, entry = false) {
    const statements = block.namedChildren;
    if (entry) {
      const frameVar = `__avf${frameId++}`;
      insert(
        block.startIndex + 1,
        `using var ${frameVar}=__AlgoViz.Enter(${JSON.stringify(method)});` +
          probe(lineOf(block), method, scope, true),
      );
    }
    walkStatements(statements, scope, method);
  }

  function wrapChildStatement(child: Node, scope: string[], method: string) {
    if (child.type === 'block') {
      walkBlock(child, scope, method, false);
      return;
    }
    if (child.type === 'if_statement' || child.type === 'for_statement' || child.type === 'foreach_statement' || child.type === 'while_statement' || child.type === 'do_statement' || child.type === 'switch_statement' || child.type === 'try_statement' || child.type === 'lock_statement' || child.type === 'using_statement') {
      insert(child.startIndex, '{');
      walkControlNode(child, scope, method);
      insert(child.endIndex, '}');
      return;
    }
    if (
      child.type === 'return_statement' ||
      child.type === 'throw_statement' ||
      child.type === 'break_statement' ||
      child.type === 'continue_statement'
    ) {
      insert(child.startIndex, '{' + probe(lineOf(child), method, scope));
      insert(child.endIndex, '}');
      return;
    }
    if (child.type === 'expression_statement') {
      insert(child.startIndex, '{');
      insert(child.endIndex, probe(lineOf(child), method, scope) + '}');
      return;
    }
    if (child.type === 'empty_statement') {
      insert(child.startIndex, '{' + probe(lineOf(child), method, scope));
      insert(child.endIndex, '}');
    }
  }

  function walkControlNode(node: Node, scope: string[], method: string) {
    if (node.type === 'for_statement') {
      const init = node.childForFieldName('initializer');
      const loopScope = [...scope];
      if (init && init.type === 'variable_declaration') {
        for (const n of getDeclaratorNames(init, true)) {
          if (!loopScope.includes(n)) loopScope.push(n);
        }
      }
      const body = node.childForFieldName('body');
      if (body) wrapChildStatement(body, loopScope, method);
      return;
    }

    if (node.type === 'foreach_statement') {
      const loopScope = [...scope];
      const left = node.childForFieldName('left');
      if (left && left.type === 'identifier' && !loopScope.includes(left.text)) {
        loopScope.push(left.text);
      }
      const body = node.childForFieldName('body');
      if (body) wrapChildStatement(body, loopScope, method);
      return;
    }

    if (node.type === 'while_statement' || node.type === 'do_statement' || node.type === 'lock_statement' || node.type === 'using_statement') {
      const body =
        node.childForFieldName('body') ??
        (node.type === 'lock_statement' && node.namedChildren.length >= 2
          ? node.namedChildren[node.namedChildren.length - 1]
          : null);
      if (body) wrapChildStatement(body, scope, method);
      return;
    }

    if (node.type === 'if_statement') {
      const consequence = node.childForFieldName('consequence');
      if (consequence) wrapChildStatement(consequence, scope, method);
      const alternative = node.childForFieldName('alternative');
      if (alternative) {
        if (alternative.type === 'if_statement') {
          walkControlNode(alternative, scope, method);
        } else {
          wrapChildStatement(alternative, scope, method);
        }
      }
      return;
    }

    if (node.type === 'switch_statement') {
      const body = node.childForFieldName('body');
      if (!body) return;
      for (const section of body.namedChildren) {
        if (section.type !== 'switch_section') continue;
        const inner = section.namedChildren.filter(
          (c) =>
            c.type !== 'switch_label' &&
            c.type !== 'case_switch_label' &&
            c.type !== 'case_pattern_switch_label' &&
            c.type !== 'default_switch_label',
        );
        walkStatements(inner, scope, method);
      }
      return;
    }

    if (node.type === 'try_statement') {
      const body = node.childForFieldName('body');
      if (body) walkBlock(body, scope, method, false);
      for (const child of node.namedChildren) {
        if (child.type === 'catch_clause') {
          const catchScope = [...scope];
          const decl = child.children.find((c) => c.type === 'catch_declaration');
          const id = decl?.childForFieldName('name') ?? decl?.children.filter((c) => c.type === 'identifier').pop();
          if (id && !catchScope.includes(id.text)) catchScope.push(id.text);
          const catchBody = child.childForFieldName('body');
          if (catchBody) walkBlock(catchBody, catchScope, method, false);
        } else if (child.type === 'finally_clause') {
          const finBody = child.childForFieldName('body') ?? child.children.find((c) => c.type === 'block');
          if (finBody) walkBlock(finBody, scope, method, false);
        }
      }
      return;
    }

    if (node.type === 'block') {
      walkBlock(node, scope, method, false);
    }
  }

  function visitCallable(node: Node) {
    const body = node.childForFieldName('body');
    if (!body || body.type !== 'block') return;
    const nameNode = node.childForFieldName('name');
    const methodName = nameNode ? nameNode.text : node.type === 'constructor_declaration' ? 'ctor' : 'method';
    const paramList = node.childForFieldName('parameters');
    const scope = [...getParamNames(paramList)];
    const isStatic = isStaticMember(node);

    if (node.type === 'method_declaration' || node.type === 'constructor_declaration') {
      for (const sf of getEnclosingStaticFields(node)) {
        if (!scope.includes(sf)) scope.push(sf);
      }
      if (!isStatic && node.type === 'method_declaration' && !scope.includes('this')) {
        scope.push('this');
      }
    }

    walkBlock(body, scope, methodName, true);
  }

  function visit(node: Node) {
    if (
      node.type === 'method_declaration' ||
      node.type === 'constructor_declaration'
    ) {
      visitCallable(node);
      return;
    }
    for (let i = 0; i < node.childCount; i++) {
      const child = node.child(i);
      if (child) visit(child);
    }
  }

  // Handle top-level statements if present, otherwise traverse type declarations.
  const globalStatements = root.namedChildren.filter((c) => c.type === 'global_statement');
  if (globalStatements.length > 0) {
    const unwrapped = globalStatements.map((g) => g.namedChildren[0]).filter(Boolean);
    walkStatements(unwrapped, [], 'Main');
  }
  for (const child of root.namedChildren) {
    if (child.type !== 'global_statement') visit(child);
  }

  let output = source;
  const ordered = [...edits.entries()].sort((a, b) => b[0] - a[0]);
  for (const [offset, parts] of ordered) {
    output = output.slice(0, offset) + parts.join('') + output.slice(offset);
  }

  const limit = Math.min(5000, Math.max(1, Math.trunc(maxSteps)));
  const preamble = buildImplicitUsingsPreamble(source);
  return preamble + output + '\n' + csharpTrace(limit);
}

const IMPLICIT_USINGS = [
  'System',
  'System.Collections.Generic',
  'System.Linq',
  'System.Text',
  'System.Threading.Tasks',
];

function buildImplicitUsingsPreamble(source: string): string {
  // Don't insert before extern alias directives, which C# requires to come first.
  if (/^\s*extern\s+alias\b/m.test(source)) return '';
  const missing = IMPLICIT_USINGS.filter((ns) => {
    const escaped = ns.replace(/\./g, '\\.');
    return !new RegExp(`^\\s*global\\s+using\\s+${escaped}\\s*;`, 'm').test(source);
  });
  if (missing.length === 0) return '';
  return missing.map((ns) => `global using ${ns};`).join(' ') + '\n#line 1 "example.cs"\n';
}
