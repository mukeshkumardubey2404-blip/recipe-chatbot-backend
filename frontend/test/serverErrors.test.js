import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseServerMessage } from '../src/services/chatSessionAdapter.js';

const errorEvent = (payload) => parseServerMessage(JSON.stringify({ type: 'error', payload }));

test('a rate limit error explains itself in plain words', () => {
  const event = errorEvent({ code: 'rate_limited' });
  assert.equal(event.message, 'You are sending messages too fast. Please wait a moment and try again.');
  assert.equal(event.code, 'rate_limited');
});

test('other error codes keep the generic server error text', () => {
  assert.equal(errorEvent({ code: 'too_long' }).message, 'Server error: too_long');
  assert.equal(errorEvent({ message: 'Custom text', code: 'rate_limited' }).message, 'Custom text');
});
