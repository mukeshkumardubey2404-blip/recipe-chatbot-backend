import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';

async function fakeDetectIntent(userText, state) {
    const slots = {};
    slots[state.missing[0]] = userText;
    return { understood: true, slots, reply: 'missing: ' + state.missing.join(',') };
}

let server;
let url;

before(async () => {
    server = createServer({ questions: ['cuisine', 'diet'], detectIntent: fakeDetectIntent });
    await new Promise((resolve) => server.listen(0, resolve));
    url = `ws://localhost:${server.address().port}/ws`;
});

after(() => new Promise((resolve) => server.close(resolve)));

function nextMessage(socket) {
    return new Promise((resolve) => {
        socket.once('message', (data) => resolve(JSON.parse(data.toString())));
    });
}

function sendText(socket, text) {
    socket.send(JSON.stringify({ type: 'user_message', payload: { text } }));
}

test('two sessions do not share answers', async () => {
    const a = new WebSocket(url);
    const b = new WebSocket(url);
    await Promise.all([nextMessage(a), nextMessage(b)]);

    sendText(a, 'Italian');
    assert.equal((await nextMessage(a)).payload.text, 'missing: cuisine,diet');

    sendText(b, 'Indian');
    assert.equal((await nextMessage(b)).payload.text, 'missing: cuisine,diet');

    sendText(a, 'vegan');
    assert.equal((await nextMessage(a)).payload.text, 'missing: diet');

    a.terminate();
    b.terminate();
});

test('reset starts again with no old answers', async () => {
    const a = new WebSocket(url);
    await nextMessage(a);

    sendText(a, 'Italian');
    await nextMessage(a);

    a.send(JSON.stringify({ type: 'reset' }));
    assert.equal((await nextMessage(a)).type, 'reset_done');

    sendText(a, 'Mexican');
    assert.equal((await nextMessage(a)).payload.text, 'missing: cuisine,diet');
    a.terminate();
});