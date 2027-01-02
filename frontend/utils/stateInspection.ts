import type { ExecutionStep, VariableMap } from '../../types';

export interface StackBinding {
  name: string;
  kind: 'value' | 'reference';
  displayValue: string;
  heapId?: string;
}

export interface HeapEntryField {
  key: string;
  displayValue: string;
  heapId?: string;
}

export interface HeapObject {
  id: string;
  addr?: number;
  kind: 'array' | 'object';
  label: string;
  fields: HeapEntryField[];
  referencedBy: string[];
  truncated?: boolean;
}

export interface StackAndHeapSnapshot {
  callStack: string[];
  depth: number;
  bindings: StackBinding[];
  heap: HeapObject[];
  sharedCount: number;
}

export type DiffStatus = 'added' | 'removed' | 'modified' | 'unchanged';

export interface ElementDiff {
  key: string;
  status: DiffStatus;
  before: string;
  after: string;
}

export interface VariableDiffEntry {
  name: string;
  status: DiffStatus;
  before: string;
  after: string;
  refChanged?: boolean;
  details: ElementDiff[];
}

export interface StepDiffResult {
  fromLine: number;
  toLine: number;
  addedCount: number;
  removedCount: number;
  modifiedCount: number;
  entries: VariableDiffEntry[];
}

const MAX_HEAP_OBJECTS = 60;
const MAX_FIELDS_PER_OBJECT = 24;

function isRecord(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function getAddr(val: unknown): number | undefined {
  if (isRecord(val) && typeof val.__addr === 'number') {
    return val.__addr;
  }
  return undefined;
}

export function formatShortValue(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'string') {
    return val.length > 36 ? `"${val.slice(0, 33)}…"` : `"${val}"`;
  }
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    const preview = val.slice(0, 6).map((v) => (isRecord(v) || Array.isArray(v) ? '…' : String(v)));
    return `[${preview.join(', ')}${val.length > 6 ? `, …(${val.length})` : ''}]`;
  }
  if (isRecord(val)) {
    const addr = getAddr(val);
    if (addr !== undefined) return `@${addr}`;
    const keys = Object.keys(val).filter((k) => k !== '__addr');
    return `{${keys.slice(0, 3).join(', ')}${keys.length > 3 ? ', …' : ''}}`;
  }
  return String(val);
}

/**
 * Derive a Stack + Heap view directly from an existing ExecutionStep without duplicating state.
 * Uses `__addr` when emitted by C++/C# engines to preserve shared object identity and aliasing.
 */
export function extractStackAndHeap(step: ExecutionStep): StackAndHeapSnapshot {
  const vars: VariableMap = step.variables ?? {};
  const callStack = Array.isArray(step.callStack) && step.callStack.length > 0 ? step.callStack : ['main'];
  const bindings: StackBinding[] = [];
  const heapMap = new Map<string, HeapObject>();
  const refIndex = new WeakMap<object, string>();
  let syntheticSeq = 1;

  const ensureHeapObject = (val: object, label: string, referrer: string): string => {
    const addr = getAddr(val);
    let id = addr !== undefined ? `@${addr}` : refIndex.get(val);
    if (!id) {
      id = `#${syntheticSeq++}`;
      refIndex.set(val, id);
    }

    const existing = heapMap.get(id);
    if (existing) {
      if (!existing.referencedBy.includes(referrer)) {
        existing.referencedBy.push(referrer);
      }
      return id;
    }

    if (heapMap.size >= MAX_HEAP_OBJECTS) {
      return id;
    }

    const entry: HeapObject = {
      id,
      addr,
      kind: Array.isArray(val) ? 'array' : 'object',
      label,
      fields: [],
      referencedBy: [referrer],
    };
    heapMap.set(id, entry);

    if (Array.isArray(val)) {
      const limit = Math.min(val.length, MAX_FIELDS_PER_OBJECT);
      for (let i = 0; i < limit; i++) {
        const item = val[i];
        if (item !== null && typeof item === 'object') {
          const childId = ensureHeapObject(item, `${label}[${i}]`, `${id}[${i}]`);
          entry.fields.push({ key: `[${i}]`, displayValue: childId, heapId: childId });
        } else {
          entry.fields.push({ key: `[${i}]`, displayValue: formatShortValue(item) });
        }
      }
      if (val.length > limit) entry.truncated = true;
    } else {
      const keys = Object.keys(val).filter((k) => k !== '__addr');
      const limit = Math.min(keys.length, MAX_FIELDS_PER_OBJECT);
      for (let i = 0; i < limit; i++) {
        const key = keys[i];
        const fieldVal = (val as Record<string, unknown>)[key];
        if (fieldVal !== null && typeof fieldVal === 'object') {
          const childId = ensureHeapObject(fieldVal, key, `${id}.${key}`);
          entry.fields.push({ key, displayValue: childId, heapId: childId });
        } else {
          entry.fields.push({ key, displayValue: formatShortValue(fieldVal) });
        }
      }
      if (keys.length > limit) entry.truncated = true;
    }

    return id;
  };

  for (const [name, value] of Object.entries(vars)) {
    if (value !== null && typeof value === 'object') {
      const heapId = ensureHeapObject(value, name, name);
      bindings.push({
        name,
        kind: 'reference',
        displayValue: formatShortValue(value),
        heapId,
      });
    } else {
      bindings.push({
        name,
        kind: 'value',
        displayValue: formatShortValue(value),
      });
    }
  }

  const heap = Array.from(heapMap.values());
  const sharedCount = heap.filter((obj) => obj.referencedBy.length > 1).length;

  return {
    callStack,
    depth: callStack.length,
    bindings,
    heap,
    sharedCount,
  };
}

function stableEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!stableEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const recA = a as Record<string, unknown>;
  const recB = b as Record<string, unknown>;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => Object.prototype.hasOwnProperty.call(recB, k) && stableEqual(recA[k], recB[k]));
}

/**
 * Compare variable, array, object, and reference state between any two timeline steps.
 */
export function diffExecutionSteps(beforeStep: ExecutionStep, afterStep: ExecutionStep): StepDiffResult {
  const beforeVars = beforeStep.variables ?? {};
  const afterVars = afterStep.variables ?? {};
  const allNames = Array.from(new Set([...Object.keys(beforeVars), ...Object.keys(afterVars)])).sort();

  const entries: VariableDiffEntry[] = [];
  let addedCount = 0;
  let removedCount = 0;
  let modifiedCount = 0;

  for (const name of allNames) {
    const hasBefore = Object.prototype.hasOwnProperty.call(beforeVars, name);
    const hasAfter = Object.prototype.hasOwnProperty.call(afterVars, name);
    const bVal = beforeVars[name];
    const aVal = afterVars[name];

    if (!hasBefore && hasAfter) {
      addedCount++;
      entries.push({
        name,
        status: 'added',
        before: '—',
        after: formatShortValue(aVal),
        details: [],
      });
      continue;
    }
    if (hasBefore && !hasAfter) {
      removedCount++;
      entries.push({
        name,
        status: 'removed',
        before: formatShortValue(bVal),
        after: '—',
        details: [],
      });
      continue;
    }

    const beforeAddr = getAddr(bVal);
    const afterAddr = getAddr(aVal);
    const refChanged = beforeAddr !== undefined && afterAddr !== undefined && beforeAddr !== afterAddr;

    if (!refChanged && stableEqual(bVal, aVal)) {
      entries.push({
        name,
        status: 'unchanged',
        before: formatShortValue(bVal),
        after: formatShortValue(aVal),
        details: [],
      });
      continue;
    }

    modifiedCount++;
    const details: ElementDiff[] = [];

    if (Array.isArray(bVal) && Array.isArray(aVal)) {
      const maxLen = Math.min(Math.max(bVal.length, aVal.length), 32);
      for (let i = 0; i < maxLen; i++) {
        if (i >= bVal.length) {
          details.push({ key: `[${i}]`, status: 'added', before: '—', after: formatShortValue(aVal[i]) });
        } else if (i >= aVal.length) {
          details.push({ key: `[${i}]`, status: 'removed', before: formatShortValue(bVal[i]), after: '—' });
        } else if (!stableEqual(bVal[i], aVal[i])) {
          details.push({
            key: `[${i}]`,
            status: 'modified',
            before: formatShortValue(bVal[i]),
            after: formatShortValue(aVal[i]),
          });
        }
      }
    } else if (isRecord(bVal) && isRecord(aVal)) {
      const keys = Array.from(new Set([...Object.keys(bVal), ...Object.keys(aVal)])).filter((k) => k !== '__addr');
      for (const k of keys.slice(0, 24)) {
        const hb = Object.prototype.hasOwnProperty.call(bVal, k);
        const ha = Object.prototype.hasOwnProperty.call(aVal, k);
        if (!hb && ha) {
          details.push({ key: k, status: 'added', before: '—', after: formatShortValue(aVal[k]) });
        } else if (hb && !ha) {
          details.push({ key: k, status: 'removed', before: formatShortValue(bVal[k]), after: '—' });
        } else if (!stableEqual(bVal[k], aVal[k])) {
          details.push({
            key: k,
            status: 'modified',
            before: formatShortValue(bVal[k]),
            after: formatShortValue(aVal[k]),
          });
        }
      }
    }

    entries.push({
      name,
      status: 'modified',
      before: formatShortValue(bVal),
      after: formatShortValue(aVal),
      refChanged,
      details,
    });
  }

  return {
    fromLine: beforeStep.line,
    toLine: afterStep.line,
    addedCount,
    removedCount,
    modifiedCount,
    entries,
  };
}
