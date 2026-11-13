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
