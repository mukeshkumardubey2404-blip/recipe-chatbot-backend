import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
let outDir;
let html;

before(async () => {
  outDir = mkdtempSync(path.join(tmpdir(), 'fourloop-build-'));
  await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } });
  html = readFileSync(path.join(outDir, 'index.html'), 'utf8');
});

after(() => {
  rmSync(outDir, { recursive: true, force: true });
});

test('the production page has the app title and no dev entry point', () => {
  assert.match(html, /<title>Fourloop Recipe Chatbot<\/title>/);
  assert.doesNotMatch(html, /\/src\/main\.jsx/);
});

test('built JS and CSS are linked from the site root and exist', () => {
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  assert.ok(assets.some((a) => a.endsWith('.js')), 'a script bundle is linked');
  assert.ok(assets.some((a) => a.endsWith('.css')), 'a stylesheet is linked');
  for (const asset of assets) {
    assert.ok(existsSync(path.join(outDir, asset)), `${asset} exists in the build`);
  }
});