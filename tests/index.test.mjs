// Integrity of the Mythos Action Hub catalogue (STD-006.R5: automated tests for a production repository).
// Zero dependencies: `node --test tests/*.test.mjs`. Mythos Controller trusts index.json to locate and verify packages, so
// every listed version must exist with the recorded size and SHA-256, and no package file may be unlisted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8'));
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ID = /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9.-]*$/;
const fileOf = (id, version) => join('packages', id, `${id}-${version}.mcaction`);

test('index.json: format 1, repository, package list', () => {
  assert.equal(index.format, 1);
  assert.equal(index.repository, 'othoth77/mythos-action-hub');
  assert.ok(Array.isArray(index.packages));
});

test('packages: unique ids, SemVer versions, unique per package', () => {
  const ids = new Set();
  for (const p of index.packages) {
    assert.match(p.id, ID, `package id ${p.id}`);
    assert.ok(!ids.has(p.id), `duplicate package id ${p.id}`);
    ids.add(p.id);
    assert.ok(Array.isArray(p.versions) && p.versions.length > 0, `${p.id}: no versions`);
    const seen = new Set();
    for (const v of p.versions) {
      assert.match(v.version, SEMVER, `${p.id}: version ${v.version}`);
      assert.ok(!seen.has(v.version), `${p.id}: duplicate version ${v.version}`);
      seen.add(v.version);
      assert.match(v.sha256, HEX64, `${p.id}@${v.version}: sha256`);
      assert.ok(Number.isInteger(v.size) && v.size > 0, `${p.id}@${v.version}: size`);
    }
  }
});

test('every listed version exists with the recorded size and SHA-256', () => {
  for (const p of index.packages) {
    for (const v of p.versions) {
      const f = join(root, fileOf(p.id, v.version));
      assert.ok(existsSync(f), `missing ${fileOf(p.id, v.version)}`);
      const buf = readFileSync(f);
      assert.equal(buf.length, v.size, `${p.id}@${v.version}: size`);
      assert.equal(createHash('sha256').update(buf).digest('hex'), v.sha256, `${p.id}@${v.version}: sha256`);
    }
  }
});

test('no package file is missing from index.json', () => {
  const listed = new Set(index.packages.flatMap((p) => p.versions.map((v) => fileOf(p.id, v.version))));
  const dir = join(root, 'packages');
  for (const id of readdirSync(dir)) {
    if (!statSync(join(dir, id)).isDirectory()) { assert.fail(`unexpected file packages/${id}`); }
    for (const f of readdirSync(join(dir, id))) assert.ok(listed.has(join('packages', id, f)), `unlisted packages/${id}/${f}`);
  }
});
