import assert from 'node:assert/strict';
import { test } from 'node:test';

import { driftProblems, isBelowFloor, renderRuntimeFile, readProject } from './node-runtime.mjs';

const project = () => readProject();
const problemsWith = (change) => {
  const files = project();
  change(files);
  return driftProblems(files).join('\n');
};

test('the repository is in sync with .nvmrc', () => {
  assert.deepEqual(driftProblems(project()), []);
});

test('a version below the security floor of its line is refused', () => {
  for (const version of ['22.23.5', '24.23.0', '26.15.0', '25.9.0', '26']) {
    assert.equal(isBelowFloor(version), true, version);
  }
  for (const version of ['22.24.0', '24.24.0', '26.15.1', '27.0.0']) {
    assert.equal(isBelowFloor(version), false, version);
  }
});

test('a changed .nvmrc without a sync is reported', () => {
  assert.match(
    problemsWith((files) => (files['.nvmrc'] = '26.99.0\n')),
    /node-runtime\.yml/u,
  );
});

test('a Dockerfile, workflow or compose file that names its own Node version is reported', () => {
  for (const [file, line] of [
    ['Dockerfile', '\nFROM node:26-bookworm-slim\n'],
    ['.github/workflows/ci.yml', '\n          node-version: 26\n'],
    ['docker-compose.yml', '\n    image: node:22-alpine\n'],
  ]) {
    assert.match(
      problemsWith((files) => (files[file] += line)),
      new RegExp(`${file.replaceAll('.', '\\.')}: names its own Node version`, 'u'),
    );
  }
});

test('a Node service built without the generated build argument is reported', () => {
  const extend = /\n {4}extends: \{ file: node-runtime\.yml, service: node-runtime \}/u;
  assert.match(
    problemsWith(
      (files) => (files['docker-compose.yml'] = files['docker-compose.yml'].replace(extend, '')),
    ),
    /watchdog: builds a Node image without extending node-runtime/u,
  );
});

test('the generated file carries exactly the version it was given', () => {
  assert.match(renderRuntimeFile('26.15.1'), /NODE_VERSION: '26\.15\.1'/u);
});
