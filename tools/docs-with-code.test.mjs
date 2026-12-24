import assert from 'node:assert/strict';
import test from 'node:test';

import { docsProblem } from './docs-with-code.mjs';

const code = 'src/main.ts';

test('code with a document and a Docs line passes', () => {
  assert.equal(
    docsProblem({ files: [code, 'docs/faq.md'], message: 'fix: x\n\nDocs: updated the FAQ' }),
    undefined,
  );
});

test('code without a Docs line, or with a false one, is refused', () => {
  assert.match(docsProblem({ files: [code], message: 'fix: x' }), /no "Docs:" line/u);
  assert.match(
    docsProblem({ files: [code], message: 'fix: x\n\nDocs: updated the FAQ' }),
    /changes no document/u,
  );
});

test('"none" needs a real reason', () => {
  assert.match(docsProblem({ files: [code], message: 'x\n\nDocs: none' }), /three words/u);
  assert.match(docsProblem({ files: [code], message: 'x\n\nDocs: none - typo' }), /three words/u);
  assert.equal(
    docsProblem({ files: [code], message: 'x\n\nDocs: none \u2014 renamed one private variable' }),
    undefined,
  );
});

test('a change without code, and a dependency robot, need no line', () => {
  assert.equal(docsProblem({ files: ['README.md'], message: 'docs: x' }), undefined);
  assert.equal(
    docsProblem({ files: ['package.json'], message: 'bump', author: 'dependabot[bot]' }),
    undefined,
  );
});
