import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

test('password privacy allows hover fade on cursor entry', () => {
  const guard = main.match(/function isHoverFadeSuppressedLocally\(\): boolean \{([\s\S]*?)\r?\n\}/);
  assert.ok(guard);
  assert.doesNotMatch(guard[1], /\bprivacyActive\b/);
});

test('focusing a password field preserves an active hover fade', () => {
  const listener = main.match(/listen<boolean>\('kuro-privacy', \(ev\) => \{([\s\S]*?)\r?\n  \}\);/);
  assert.ok(listener);
  assert.doesNotMatch(listener[1], /setHoverFadeState\(/);
});
