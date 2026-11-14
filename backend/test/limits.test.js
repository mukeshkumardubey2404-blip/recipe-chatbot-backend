import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedOrigin, createRateLimiter } from '../src/limits.js';

test('allows connections without an Origin header (not a browser)', () => {
    assert.equal(isAllowedOrigin(undefined, 'localhost:3000'), true);
});

test('allows the Vite dev server and the server itself', () => {
    assert.equal(isAllowedOrigin('http://localhost:5173', 'localhost:3000'), true);
    assert.equal(isAllowedOrigin('https://fourloop.azurewebsites.net', 'fourloop.azurewebsites.net'), true);
});

test('blocks other websites and broken origins', () => {
    assert.equal(isAllowedOrigin('https://evil.example', 'localhost:3000'), false);
    assert.equal(isAllowedOrigin('not a url', 'localhost:3000'), false);
});

test('rate limiter allows max messages per window, then blocks', () => {
    const allow = createRateLimiter(3, 1000);
    assert.equal(allow(0), true);
    assert.equal(allow(100), true);
    assert.equal(allow(200), true);
    assert.equal(allow(300), false);   // 4th message inside 1 second
    assert.equal(allow(1001), true);   // first message is now older than 1 second
});

test('each socket gets its own rate limiter', () => {
    const first = createRateLimiter(1, 1000);
    const second = createRateLimiter(1, 1000);
    assert.equal(first(0), true);
    assert.equal(first(1), false);
    assert.equal(second(1), true);
});