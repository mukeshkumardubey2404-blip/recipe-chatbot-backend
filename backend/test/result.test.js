import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';
import { buildResult } from '../src/engine/result.js';

test('not complete returns complete false', () => {
    const c = new Conversation(['cuisine', 'diet']);
    c.setAnswer('cuisine', 'Italian');
    assert.equal(buildResult(c).complete, false);
});

test('complete returns answers and summary', () => {
    const c = new Conversation(['cuisine', 'diet']);
    c.setAnswer('cuisine', 'Italian');
    c.setAnswer('diet', 'vegan');
    const r = buildResult(c);
    assert.equal(r.complete, true);
    assert.equal(r.summary, 'cuisine: Italian\ndiet: vegan');
});