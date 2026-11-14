import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHAT_SESSION_ACTION,
  CONNECTION_STATUS,
  chatSessionReducer,
  createInitialChatSessionState,
} from '../src/hooks/useChatSession.js';
import { parseServerMessage, serializeReset, serializeUserMessage } from '../src/services/chatSessionAdapter.js';

test('a session can connect, send a message, and receive the current backend reply', () => {
  let state = createInitialChatSessionState();
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.CONNECTION_STATUS_CHANGED,
    payload: CONNECTION_STATUS.CONNECTING,
  });

  const hello = parseServerMessage(JSON.stringify({
    type: 'hello',
    payload: { sessionId: 'session-1' },
    timestamp: '2026-10-31T10:00:00.000Z',
  }));
  assert.equal(hello.type, 'hello');
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.SESSION_STARTED,
    payload: hello.sessionId,
  });
  assert.equal(state.connectionStatus, CONNECTION_STATUS.CONNECTED);
  assert.equal(state.sessionId, 'session-1');

  const outbound = JSON.parse(serializeUserMessage('  pasta  '));
  assert.deepEqual(outbound, { type: 'user_message', payload: { text: 'pasta' } });
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
    payload: { sender: 'user', text: outbound.payload.text, timestamp: '2026-10-31T10:00:01.000Z' },
  });

  const reply = parseServerMessage(JSON.stringify({
    type: 'bot_message',
    payload: { sender: 'bot', text: 'You said: pasta', timestamp: '2026-10-31T10:00:02.000Z' },
    timestamp: '2026-10-31T10:00:02.000Z',
  }));
  assert.equal(reply.type, 'bot_message');
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
    payload: reply.message,
  });

  assert.deepEqual(state.messages.map(({ sender, text }) => ({ sender, text })), [
    { sender: 'user', text: 'pasta' },
    { sender: 'bot', text: 'You said: pasta' },
  ]);
});

test('bot replies stay in arrival order and server errors stay out of the transcript', () => {
  let state = chatSessionReducer(createInitialChatSessionState(), {
    type: CHAT_SESSION_ACTION.SESSION_STARTED,
    payload: 'session-1',
  });
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
    payload: { sender: 'user', text: 'How do I make pasta?', timestamp: '2026-10-31T10:00:00.000Z' },
  });

  for (const [text, timestamp] of [
    ['Boil the water.', '2026-10-31T10:00:01.000Z'],
    ['Add the pasta.', '2026-10-31T10:00:02.000Z'],
  ]) {
    const reply = parseServerMessage(JSON.stringify({
      type: 'bot_message',
      payload: { sender: 'bot', text, timestamp },
    }));
    assert.equal(reply.type, 'bot_message');
    state = chatSessionReducer(state, {
      type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
      payload: reply.message,
    });
  }

  const serverError = parseServerMessage(JSON.stringify({
    type: 'error',
    payload: { message: 'Please try again' },
  }));
  assert.equal(serverError.type, 'error');
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.ERROR_REPORTED,
    payload: serverError.message,
  });

  assert.deepEqual(state.messages.map(({ sender, text }) => ({ sender, text })), [
    { sender: 'user', text: 'How do I make pasta?' },
    { sender: 'bot', text: 'Boil the water.' },
    { sender: 'bot', text: 'Add the pasta.' },
  ]);
  assert.equal(state.error, 'Please try again');
  assert.equal(state.connectionStatus, CONNECTION_STATUS.CONNECTED);
});

test('server errors preserve the session and reset clears only conversation data', () => {
  let state = chatSessionReducer(createInitialChatSessionState(), {
    type: CHAT_SESSION_ACTION.SESSION_STARTED,
    payload: 'session-1',
  });
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
    payload: { sender: 'user', text: 'hello', timestamp: '2026-10-31T10:00:00.000Z' },
  });

  const serverError = parseServerMessage(JSON.stringify({ type: 'error', payload: { code: 'too_long' } }));
  assert.equal(serverError.type, 'error');
  assert.equal(serverError.code, 'too_long');
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.ERROR_REPORTED,
    payload: serverError.message,
  });
  assert.equal(state.connectionStatus, CONNECTION_STATUS.CONNECTED);
  assert.equal(state.error, 'Server error: too_long');

  assert.deepEqual(JSON.parse(serializeReset()), { type: 'reset', payload: {} });
  assert.equal(parseServerMessage(JSON.stringify({ type: 'reset_done', payload: {} })).type, 'reset_done');
  state = chatSessionReducer(state, { type: CHAT_SESSION_ACTION.SESSION_RESET });
  assert.equal(state.sessionId, 'session-1');
  assert.deepEqual(state.messages, []);
  assert.equal(state.error, null);

  const greeting = parseServerMessage(JSON.stringify({
    type: 'bot_message',
    payload: { sender: 'bot', text: 'What would you like to cook?', timestamp: '2026-10-31T10:00:01.000Z' },
  }));
  assert.equal(greeting.type, 'bot_message');
  state = chatSessionReducer(state, {
    type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
    payload: greeting.message,
  });
  assert.deepEqual(state.messages.map(({ sender, text }) => ({ sender, text })), [
    { sender: 'bot', text: 'What would you like to cook?' },
  ]);
});

test('the adapter rejects blank, oversized, and malformed messages', () => {
  assert.throws(() => serializeUserMessage('   '), RangeError);
  assert.throws(() => serializeUserMessage('x'.repeat(501)), RangeError);
  assert.throws(() => parseServerMessage('{'), /invalid JSON/);
  assert.throws(() => parseServerMessage(JSON.stringify({ type: 'hello', payload: {} })), /session ID/);
});

test('recipe and fallback metadata survive the adapter and reducer', () => {
  const recipe = {
    title: 'Tomato pasta',
    ingredients: ['Pasta', 'Tomatoes'],
    steps: ['Boil water', 'Cook pasta'],
    prepTime: '10 minutes',
  };
  const event = parseServerMessage(JSON.stringify({
    type: 'bot_message',
    payload: {
      sender: 'bot', text: 'Recipe ready', timestamp: '2026-11-12T10:00:00.000Z',
      recipe, notice: 'clarification',
    },
  }));
  assert.equal(event.type, 'bot_message');
  assert.deepEqual(event.message.recipe, recipe);
  assert.equal(event.message.notice, 'clarification');

  const state = chatSessionReducer(createInitialChatSessionState(), {
    type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
    payload: event.message,
  });
  assert.deepEqual(state.messages[0].recipe, recipe);
  assert.equal(state.messages[0].notice, 'clarification');

  const plain = parseServerMessage(JSON.stringify({
    type: 'bot_message',
    payload: { sender: 'bot', text: 'Hello', timestamp: '2026-11-12T10:00:00.000Z' },
  }));
  assert.equal(plain.type, 'bot_message');
  assert.equal(plain.message.recipe, undefined);
  assert.equal(plain.message.notice, undefined);
});

test('reset serialization and typed server errors preserve their meaning', () => {
  assert.deepEqual(JSON.parse(serializeReset()), { type: 'reset', payload: {} });
  const error = parseServerMessage(JSON.stringify({
    type: 'error', payload: { code: 'provider_error', message: 'Recipe service is unavailable' },
  }));
  assert.deepEqual(error, {
    type: 'error', code: 'provider_error', message: 'Recipe service is unavailable',
  });
});

test('malformed optional recipe and notice fields are rejected', () => {
  const base = { sender: 'bot', text: 'Recipe ready', timestamp: '2026-11-12T10:00:00.000Z' };
  const parsePayload = (extra) => parseServerMessage(JSON.stringify({
    type: 'bot_message', payload: { ...base, ...extra },
  }));

  assert.throws(() => parsePayload({ recipe: { title: ' ', ingredients: ['Pasta'], steps: ['Boil'] } }), /invalid recipe/);
  assert.throws(() => parsePayload({ recipe: { title: 'Pasta', ingredients: [], steps: ['Boil'] } }), /invalid recipe/);
  assert.throws(() => parsePayload({ recipe: { title: 'Pasta', ingredients: ['Pasta'], steps: [5] } }), /invalid recipe/);
  assert.throws(() => parsePayload({ notice: 'unknown' }), /invalid notice/);
});

const user = (text, id) => ({ sender: 'user', text, timestamp: '2026-11-14T10:00:00.000Z', ...(id ? { id } : {}) });
const bot = (text, id) => ({ sender: 'bot', text, timestamp: '2026-11-14T10:00:01.000Z', ...(id ? { id } : {}) });
const apply = (state, ...actions) => actions.reduce(chatSessionReducer, state);
const started = (sessionId) => apply(createInitialChatSessionState(), {
  type: CHAT_SESSION_ACTION.SESSION_STARTED,
  payload: sessionId,
});

test('a reconnect keeps the visible history and switches to the new session', () => {
  const state = apply(started('old'),
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: user('pasta please') },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Any allergies?') },
    { type: CHAT_SESSION_ACTION.CONNECTION_STATUS_CHANGED, payload: CONNECTION_STATUS.RECONNECTING },
    { type: CHAT_SESSION_ACTION.ERROR_REPORTED, payload: 'Connection lost. Reconnecting in 1s (attempt 1)...' },
    { type: CHAT_SESSION_ACTION.SESSION_RECONNECTED, payload: 'new' },
  );

  assert.equal(state.sessionId, 'new');
  assert.equal(state.connectionStatus, CONNECTION_STATUS.CONNECTED);
  assert.equal(state.error, null);
  assert.deepEqual(state.messages.map((m) => m.text), ['pasta please', 'Any allergies?']);
});

test('a new session without a reconnect still starts with an empty chat', () => {
  const state = apply(started('old'),
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: user('hello') },
    { type: CHAT_SESSION_ACTION.SESSION_STARTED, payload: 'other' },
  );
  assert.deepEqual(state.messages, []);
});

test('a message with an ID that is already shown is ignored', () => {
  const state = apply(started('s1'),
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Hi!', 'm1') },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Hi!', 'm1') },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Next question', 'm2') },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('No id') },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('No id') },
  );
  assert.deepEqual(state.messages.map((m) => m.text), ['Hi!', 'Next question', 'No id', 'No id']);
});

test('reset during an active chat clears messages but keeps the session', () => {
  const state = apply(started('s1'),
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: user('vegan') },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('How much time do you have?') },
    { type: CHAT_SESSION_ACTION.ERROR_REPORTED, payload: 'old error' },
    { type: CHAT_SESSION_ACTION.SESSION_RESET },
  );
  assert.equal(state.sessionId, 's1');
  assert.deepEqual(state.messages, []);
  assert.equal(state.error, null);
});

test('reset after a reconnect clears the kept history too', () => {
  const state = apply(started('old'),
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: user('pasta') },
    { type: CHAT_SESSION_ACTION.SESSION_RECONNECTED, payload: 'new' },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Connection restored, so the chat starts over.') },
    { type: CHAT_SESSION_ACTION.SESSION_RESET },
  );
  assert.equal(state.sessionId, 'new');
  assert.deepEqual(state.messages, []);
});

test('duplicate replies are still ignored after a reset', () => {
  const state = apply(started('s1'),
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Old answer', 'm7') },
    { type: CHAT_SESSION_ACTION.SESSION_RESET },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Welcome back', 'm8') },
    { type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: bot('Welcome back', 'm8') },
  );
  assert.deepEqual(state.messages.map((m) => m.text), ['Welcome back']);
});
