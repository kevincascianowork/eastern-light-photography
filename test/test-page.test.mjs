import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test, { before } from 'node:test';

const root = new URL('../', import.meta.url);
const pages = ['', 'portraits/', 'commercial/', 'booking/', 'booking/confirmation/', 'suffolk-county/', 'nassau-county/'];
const builtPage = (route) => readFileSync(new URL(`dist/${route}index.html`, root), 'utf8');

before(() => execFileSync(process.execPath, ['build.mjs'], { cwd: root }));

test('every existing main navigation links to the Test page', () => {
  for (const route of pages) {
    const nav = builtPage(route).match(/<nav\b[^>]*aria-label="Main navigation"[^>]*>([\s\S]*?)<\/nav>/i)?.[1];
    assert.ok(nav, `${route || '/'} has a main navigation`);
    assert.match(nav, /<a\b[^>]*href="\/test\/"[^>]*>Test<\/a>/, `${route || '/'} links to Test`);
  }
});

test('the built Test page is titled Test and displays only Hello World', () => {
  const html = builtPage('test/');
  assert.match(html, /<title>Test<\/title>/);
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  assert.ok(body, 'Test page has a body');
  assert.equal(body.replace(/<[^>]*>/g, '').trim(), 'Hello World');
});
