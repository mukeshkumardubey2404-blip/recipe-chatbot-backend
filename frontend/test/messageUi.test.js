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

test('the chat layout keeps Export and shows the actual connection error', () => {
  const html = renderToStaticMarkup(React.createElement(ChatLayout, {
    messages: [{ sender: 'user', text: 'Pasta', timestamp }],
    connectionStatus: 'disconnected',
    error: 'Chat connection closed',
    onRetry: () => {},
    onSend: () => {},
    disabled: true,
  }));

  assert.match(html, /Export chat/);
  assert.match(html, /role="alert"/);
  assert.match(html, /Disconnected/);
  assert.match(html, /Chat connection closed/);
  assert.match(html, /Retry/);
  assert.doesNotMatch(html, /Provider Error/);
});

test('fallback and provider error use event-driven text and available actions', () => {
  const html = renderToStaticMarkup(React.createElement(ChatLayout, {
    messages: [{ sender: 'bot', text: 'Please clarify the cuisine', timestamp }],
    connectionStatus: 'connected',
    error: 'The recipe provider is unavailable',
    errorType: 'provider',
    fallbackMessage: 'Please clarify the cuisine',
    fallbackKind: 'clarification',
    showFallback: true,
    onClarify: () => {},
    onRestart: () => {},
    onRetry: () => {},
    onSend: () => {},
    disabled: false,
  }));

  assert.match(html, /Provider Error/);
  assert.match(html, /The recipe provider is unavailable/);
  assert.match(html, /Please clarify the cuisine/);
  assert.match(html, /Needs Clarification/);
  assert.match(html, /Clarify Prompt/);
  assert.match(html, /Restart Conversation/);
  assert.doesNotMatch(html, />Retry</);
});

test('a restart notice reports completion without asking to clarify or restart again', () => {
  const html = renderToStaticMarkup(React.createElement(ChatLayout, {
    messages: [{ sender: 'bot', text: "Let's start over", timestamp, notice: 'restart' }],
    connectionStatus: 'connected',
    fallbackMessage: "Let's start over",
    fallbackKind: 'restart',
    showFallback: true,
    onClarify: () => {},
    onRestart: () => {},
    onSend: () => {},
    disabled: false,
  }));

  assert.match(html, /aria-label="Restart notice"/);
  assert.match(html, /Conversation Restarted/);
  assert.match(html, /Let&#x27;s start over/);
  assert.doesNotMatch(html, /Needs Clarification|Clarify Prompt|Restart Conversation/);
});

test('recipe data reaches the summary without losing the bot label or timestamp', () => {
  const html = renderToStaticMarkup(React.createElement(MessageList, {
    messages: [{
      sender: 'bot',
      text: 'Recipe ready',
      timestamp,
      recipe: {
        title: 'Tomato pasta',
        ingredients: ['Pasta', 'Tomatoes'],
        steps: ['Boil water', 'Cook the pasta'],
      },
    }],
    isThinking: false,
  }));

  assert.match(html, /Recipe Bot/);
  assert.match(html, /Recipe ready/);
  assert.match(html, /Tomato pasta/);
  assert.match(html, /Ingredients/);
  assert.ok(html.indexOf('Boil water') < html.indexOf('Cook the pasta'));
  assert.match(html, /<time dateTime="2026-11-06T10:00:00.000Z">[^<]+<\/time>/);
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