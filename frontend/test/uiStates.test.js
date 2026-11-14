import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const frontendRoot = fileURLToPath(new URL('../', import.meta.url));
const noop = () => {};

let vite;
let ErrorNotice;
let FallbackNotice;
let RecipeSummary;

before(async () => {
  vite = await createServer({
    root: frontendRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });
  ({ default: ErrorNotice } = await vite.ssrLoadModule('/src/components/ErrorNotice.jsx'));
  ({ default: FallbackNotice } = await vite.ssrLoadModule('/src/components/FallbackNotice.jsx'));
  ({ default: RecipeSummary } = await vite.ssrLoadModule('/src/components/RecipeSummary.jsx'));
});

after(async () => {
  await vite?.close();
});

const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));

test('ErrorNotice labels each error type and is announced as an alert', () => {
  assert.match(render(ErrorNotice, { type: 'disconnected', message: 'Lost connection' }), /Disconnected/);
  assert.match(render(ErrorNotice, { type: 'timeout' }), /Timeout Error/);
  const provider = render(ErrorNotice, { type: 'provider', message: 'The AI is busy' });
  assert.match(provider, /Provider Error/);
  assert.match(provider, /The AI is busy/);
  assert.match(provider, /role="alert"/);
});

test('ErrorNotice falls back to a readable text and shows Retry only with a handler', () => {
  const plain = render(ErrorNotice, {});
  assert.match(plain, /An error occurred\. Please try again\./);
  assert.doesNotMatch(plain, /Retry/);
  assert.match(render(ErrorNotice, { title: 'Export' }), /Export: Something went wrong\./);
  assert.match(render(ErrorNotice, { onRetry: noop }), /<button[^>]*>Retry<\/button>/);
});

test('FallbackNotice asks to clarify and offers only the actions it was given', () => {
  const both = render(FallbackNotice, { onClarify: noop, onRestart: noop });
  assert.match(both, /Needs Clarification/);
  assert.match(both, /aria-label="Clarification notice"/);
  assert.match(both, /Clarify Prompt/);
  assert.match(both, /Restart Conversation/);

  const restartOnly = render(FallbackNotice, { message: 'Try again', onRestart: noop });
  assert.match(restartOnly, /Try again/);
  assert.doesNotMatch(restartOnly, /Clarify Prompt/);
});

test('a restart notice reports the restart without offering more actions', () => {
  const html = render(FallbackNotice, { kind: 'restart', message: "Let's start over.", onClarify: noop, onRestart: noop });
  assert.match(html, /Conversation Restarted/);
  assert.match(html, /aria-label="Restart notice"/);
  assert.match(html, /Let&#x27;s start over\./);
  assert.doesNotMatch(html, /<button/);
});

test('RecipeSummary lists the title, ingredients and steps in order', () => {
  const html = render(RecipeSummary, {
    recipe: {
      title: 'Lemon Pasta',
      ingredients: ['200 g pasta', '1 lemon'],
      steps: ['Boil the pasta.', 'Add lemon zest.', 'Serve.'],
      prepTime: '5 min',
      cookTime: '10 min',
    },
  });
  assert.match(html, /<h5[^>]*>Lemon Pasta<\/h5>/);
  assert.match(html, /Prep: 5 min/);
  assert.match(html, /Cook: 10 min/);
  assert.ok(html.indexOf('200 g pasta') < html.indexOf('1 lemon'));
  assert.match(html, /<ol[^>]*>.*Boil the pasta\..*Add lemon zest\..*Serve\..*<\/ol>/);
});

test('RecipeSummary renders nothing without a recipe and skips empty sections', () => {
  assert.equal(render(RecipeSummary, {}), '');
  const html = render(RecipeSummary, { recipe: { steps: ['Mix everything.'] } });
  assert.match(html, /Recipe Details/);
  assert.doesNotMatch(html, /Ingredients/);
  assert.match(html, /Instructions/);
});

test('long ingredient and step lists stay complete', () => {
  const ingredients = Array.from({ length: 25 }, (_, i) => `Ingredient ${i + 1}`);
  const steps = Array.from({ length: 12 }, (_, i) => `Step text ${i + 1}`);
  const html = render(RecipeSummary, { recipe: { title: 'Big Stew', ingredients, steps } });
  assert.equal((html.match(/<li/g) || []).length, 37);
  assert.match(html, /Ingredient 25/);
  assert.match(html, /Step text 12/);
});
