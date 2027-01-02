// Finds where a program reads input, so the view can ask for it before running.

export interface InputRead {
  line: number;
  what: string; // `Console.ReadLine()`, `prompt()`
}

function stripComments(code: string) {
  // Keep line breaks so line numbers stay right.
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, '')
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""');
}

export function findInputReads(code: string, language: 'csharp' | 'javascript'): InputRead[] {
  const reads: InputRead[] = [];
  stripComments(code)
    .split('\n')
    .forEach((text, i) => {
      const line = i + 1;
      if (language === 'csharp') {
        for (const m of text.matchAll(/\bConsole\s*\.\s*(Read(?:Line|Key)?)\s*\(/g)) {
          reads.push({ line, what: `Console.${m[1]}()` });
        }
      } else if (/\bprompt\s*\(/.test(text)) {
        reads.push({ line, what: 'prompt()' });
      }
    });
  return reads;
}

/** What the tracer receives: lines for C# (joined back as stdin), values for JS prompt(). */
export function toInputValues(text: string, language: 'csharp' | 'javascript'): Array<string | number> | undefined {
  if (!text.trim()) return undefined;
  if (language === 'csharp') return text.replace(/\s+$/, '').split('\n');
  return text
    .split(/\n/)
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v));
}

export function countValues(text: string) {
  return text.split(/\s+/).filter(Boolean).length;
}
