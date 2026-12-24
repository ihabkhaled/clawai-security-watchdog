#!/usr/bin/env node
// .nvmrc is the only place the Node version is edited by hand.
//
//   node tools/node-runtime.mjs --sync    rewrite node-runtime.yml from .nvmrc
//   node tools/node-runtime.mjs --check   fail when anything drifted (CI)
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The lowest release of each line that carries the security fixes (nodejs.org, 2026-12-17). */
const FLOORS = { 22: [24, 0], 24: [24, 0], 26: [15, 1] };

const ROOT = new URL('../', import.meta.url);
const RUNTIME_FILE = 'node-runtime.yml';
const DOCKERFILES = ['Dockerfile', 'dashboard/Dockerfile'];
const MANIFESTS = ['package.json', 'dashboard/package.json'];
const WORKFLOWS = ['.github/workflows/ci.yml'];
const SCANNED = [...DOCKERFILES, ...WORKFLOWS, 'docker-compose.yml'];
const FILES = ['.nvmrc', RUNTIME_FILE, ...SCANNED, ...MANIFESTS];
const NODE_SERVICES = ['watchdog', 'dashboard'];
const OWN_VERSION = /(?:^|[\s'"/])node:\d|node-version:\s*['"]?\d/mu;
const EXTENDS = 'extends: { file: node-runtime.yml, service: node-runtime }';

export const ENGINES = '^22.24.0 || ^24.24.0 || >=26.15.1';

export function isBelowFloor(version) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/u.exec(version);
  if (parts === null) return true;
  const [major, minor, patch] = parts.slice(1).map(Number);
  const floor = FLOORS[major];
  if (floor === undefined) return major < 26;
  return minor < floor[0] || (minor === floor[0] && patch < floor[1]);
}

export function renderRuntimeFile(version) {
  return [
    '# Generated from .nvmrc by `node tools/node-runtime.mjs --sync`. Do not edit.',
    'services:',
    '  node-runtime:',
    '    build:',
    '      args:',
    `        NODE_VERSION: '${version}'`,
    '',
  ].join('\n');
}

export function readProject() {
  const read = (file) => readFileSync(new URL(file, ROOT), 'utf8').replaceAll('\r\n', '\n');
  return Object.fromEntries(FILES.map((file) => [file, read(file)]));
}

/** The text of one compose service: everything indented under its name. */
function serviceBlock(compose, name) {
  const start = compose.indexOf(`\n  ${name}:\n`);
  if (start === -1) return '';
  const rest = compose.slice(start + name.length + 5);
  const end = rest.search(/^ {0,2}\S/mu);
  return end === -1 ? rest : rest.slice(0, end);
}

export function driftProblems(files) {
  const version = files['.nvmrc'].trim();
  const problems = [];
  if (isBelowFloor(version)) problems.push(`.nvmrc: ${version} is below the security floor`);
  if (files[RUNTIME_FILE] !== renderRuntimeFile(version)) {
    problems.push(`${RUNTIME_FILE}: does not match .nvmrc, run --sync`);
  }
  for (const file of SCANNED) {
    if (OWN_VERSION.test(files[file])) problems.push(`${file}: names its own Node version`);
  }
  for (const file of DOCKERFILES) {
    const text = files[file];
    if (!/^ARG NODE_VERSION$[\s\S]*^FROM node:\$\{NODE_VERSION\}-/mu.test(text)) {
      problems.push(`${file}: must declare ARG NODE_VERSION before FROM node:\${NODE_VERSION}`);
    }
  }
  for (const name of NODE_SERVICES) {
    if (!serviceBlock(files['docker-compose.yml'], name).includes(EXTENDS)) {
      problems.push(`${name}: builds a Node image without extending node-runtime`);
    }
  }
  for (const file of MANIFESTS) {
    if (JSON.parse(files[file]).engines?.node !== ENGINES) {
      problems.push(`${file}: engines.node must be "${ENGINES}"`);
    }
  }
  return problems;
}

function main([mode]) {
  if (mode === '--sync') {
    const version = readFileSync(new URL('.nvmrc', ROOT), 'utf8').trim();
    if (isBelowFloor(version)) throw new Error(`${version} is below the security floor`);
    writeFileSync(fileURLToPath(new URL(RUNTIME_FILE, ROOT)), renderRuntimeFile(version));
    return;
  }
  if (mode !== '--check') throw new Error('usage: node tools/node-runtime.mjs --sync | --check');
  const problems = driftProblems(readProject());
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
