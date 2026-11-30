import { describe, it } from 'node:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileTests } from '@lezer/generator/dist/test';
import { parser } from '../src/parser';

// Each file in `cases` holds MoonScript snippets and the trees they should parse to.
const caseDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cases');

for (const file of fs.readdirSync(caseDir)) {
  if (!/\.txt$/.test(file)) continue;
  const name = /^[^.]*/.exec(file)![0];
  describe(name, () => {
    const contents = fs.readFileSync(path.join(caseDir, file), 'utf8');
    for (const { name, run } of fileTests(contents, file)) it(name, () => run(parser));
  });
}
