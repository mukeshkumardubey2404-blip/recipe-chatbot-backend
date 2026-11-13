import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const frontendRoot = fileURLToPath(new URL('../', import.meta.url));
const timestamp = '2026-11-06T10:00:00.000Z';

let vite;
let MessageBubble;
let MessageList;
let ChatLayout;

before(async () => {
  vite = await createServer({
    root: frontendRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });
  ({ default: MessageBubble } = await vite.ssrLoadModule('/src/components/MessageBubble.jsx'));
  ({ default: MessageList } = await vite.ssrLoadModule('/src/components/MessageList.jsx'));
  ({ default: ChatLayout } = await vite.ssrLoadModule('/src/components/ChatLayout.jsx'));
});

after(async () => {
  await vite?.close();
});

test('user and bot messages show their sender and a readable timestamp', () => {
  const user = renderToStaticMarkup(React.createElement(MessageBubble, {
    sender: 'user', text: 'Pasta', timestamp,
  }));
  const bot = renderToStaticMarkup(React.createElement(MessageBubble, {
    sender: 'bot', text: 'Try this recipe', timestamp,
  }));

  assert.match(user, /align-items-end/);
  assert.match(user, /You/);
  assert.match(bot, /align-items-start/);
  assert.match(bot, /Recipe Bot/);
  assert.match(user, /<time dateTime="2026-11-06T10:00:00.000Z">[^<]+<\/time>/);
  assert.match(bot, /<time dateTime="2026-11-06T10:00:00.000Z">[^<]+<\/time>/);
});

test('an invalid timestamp has a readable fallback', () => {
  const html = renderToStaticMarkup(React.createElement(MessageBubble, {
    sender: 'bot', text: 'Hello', timestamp: 'invalid',
  }));

  assert.match(html, /Time unavailable/);
  assert.doesNotMatch(html, /<time /);
});

test('the accessible chat log keeps messages in order while the bot is thinking', () => {
  const html = renderToStaticMarkup(React.createElement(MessageList, {
    messages: [
      { id: 'user-1', sender: 'user', text: 'First message', timestamp },
      { id: 'bot-1', sender: 'bot', text: 'Second message', timestamp },
    ],
    isThinking: true,
  }));

  assert.match(html, /role="log"/);
  assert.match(html, /aria-label="Chat message history"/);
  assert.match(html, /tabindex="0"/i);
  assert.ok(html.indexOf('First message') < html.indexOf('Second message'));
  assert.ok(html.indexOf('Second message') < html.indexOf('Thinking...'));
  assert.equal((html.match(/<time /g) ?? []).length, 2);
});

test('the empty state is replaced by the thinking indicator only when needed', () => {
  const empty = renderToStaticMarkup(React.createElement(MessageList, {
    messages: [], isThinking: false,
  }));
  const thinking = renderToStaticMarkup(React.createElement(MessageList, {
    messages: [], isThinking: true,
  }));

  assert.match(empty, /Conversation is empty/);
  assert.doesNotMatch(empty, /Thinking\.\.\./);
  assert.match(thinking, /Thinking\.\.\./);
  assert.doesNotMatch(thinking, /Conversation is empty/);
});

test('Reset is a separate control and shows when a reset is pending', () => {
  const props = {
    messages: [], connectionStatus: 'connected', error: null,
    onSend: () => {}, onReset: () => {}, disabled: false,
    resetDisabled: false, isResetting: false, isThinking: false,
  };
  const ready = renderToStaticMarkup(React.createElement(ChatLayout, props));
  assert.match(ready, /type="button"[^>]*>Reset chat<\/button>/);
  assert.match(ready, /type="submit"[^>]*>Send<\/button>/);

  const waiting = renderToStaticMarkup(React.createElement(ChatLayout, {
    ...props, resetDisabled: true, isResetting: true,
  }));
  assert.match(waiting, /type="button"[^>]*disabled=""[^>]*>Resetting\.\.\.<\/button>/);

  const noHandler = renderToStaticMarkup(React.createElement(ChatLayout, {
    ...props, onReset: undefined,
  }));
  assert.match(noHandler, /type="button"[^>]*disabled=""[^>]*>Reset chat<\/button>/);
});
