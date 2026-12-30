import path from 'node:path';
import { readFileSync } from 'node:fs';
import { Language, Parser } from 'web-tree-sitter';
import { instrumentCSharpWithParser } from '../backend/sandbox/transpiler/csharpInstrumenter';
import { CSHARP_TEMPLATES } from '../frontend/templates/csharpTemplates';

async function main() {
  await Parser.init({
    locateFile: (file: string) => path.resolve('public', file),
  });
  const parser = new Parser();
  const wasmPath = path.resolve('public/tree-sitter-csharp.wasm');
  const lang = await Language.load(readFileSync(wasmPath));
  parser.setLanguage(lang);

  let failed = 0;
  for (const tpl of CSHARP_TEMPLATES) {
    try {
      const instrumented = instrumentCSharpWithParser(parser, tpl.code);
      if (!instrumented.includes('__AlgoViz.Step(')) {
        throw new Error('No __AlgoViz.Step calls emitted');
      }
      console.log(`OK   ${tpl.name} (${instrumented.length} chars)`);
    } catch (error: unknown) {
      failed++;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`FAIL ${tpl.name}: ${message}`);
    }
  }

  parser.delete();
  if (failed > 0) {
    process.exit(1);
  }
}

void main();
