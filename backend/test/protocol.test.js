import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseClientEvent } from '../src/protocol/validate.js';

test('accepts a user message and trims the text', () => {
    const result = parseClientEvent('{"type":"user_message","payload":{"text":"  hi  "}}');
    assert.deepEqual(result, { ok: true, event: { type: 'user_message', payload: { text: 'hi' } } });
});

test('rejects invalid JSON', () => {
    assert.equal(parseClientEvent('not json').error, 'bad_json');
});

test('rejects an unknown type', () => {
    assert.equal(parseClientEvent('{"type":"dance"}').error, 'unknown_type');
});

test('rejects empty and too long text', () => {
    assert.equal(parseClientEvent('{"type":"user_message","payload":{"text":"  "}}').error, 'empty_text');
    const long = JSON.stringify({ type: 'user_message', payload: { text: 'a'.repeat(501) } });
    assert.equal(parseClientEvent(long).error, 'too_long');
});