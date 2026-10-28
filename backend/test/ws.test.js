import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';

let server;
let url;

before(async () => {
    server = createServer();
    await new Promise((resolve) => server.listen(0, resolve));
    url = `ws://localhost:${server.address().port}/ws`;
});

after(() => new Promise((resolve) => server.close(resolve)));

function nextMessage(socket) {
    return new Promise((resolve) => {
        socket.once('message', (data) => resolve(JSON.parse(data.toString())));
    });
}

test('greets on connect and answers a user message', async () => {
    const socket = new WebSocket(url);
    const hello = await nextMessage(socket);
    assert.equal(hello.type, 'hello');

    socket.send(JSON.stringify({ type: 'user_message', payload: { text: 'hi' } }));
    const reply = await nextMessage(socket);
    assert.equal(reply.type, 'bot_message');
    assert.equal(reply.payload.sender, 'bot');
    assert.ok(reply.payload.timestamp);
    socket.terminate();
});

test('answers bad input with an error event', async () => {
    const socket = new WebSocket(url);
    await nextMessage(socket);
    socket.send('not json');
    const reply = await nextMessage(socket);
    assert.equal(reply.type, 'error');
    assert.equal(reply.payload.code, 'bad_json');
    socket.terminate();
});