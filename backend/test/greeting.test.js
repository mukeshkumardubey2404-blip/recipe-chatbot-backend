import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';

// Waits until `count` messages have arrived and returns them as a list.
// Collecting them together means two quick messages are never missed.
function waitFor(socket, count) {
    return new Promise((resolve) => {
        const list = [];
        socket.on('message', (data) => {
            list.push(JSON.parse(data.toString()));
            if (list.length === count) {
                resolve(list);
            }
        });
    });
}

test('the bot greets after hello and again after a reset', async () => {
    const server = createServer({ greeting: 'Hi, I am Chef Luigi!' });
    await new Promise((resolve) => server.listen(0, resolve));
    const socket = new WebSocket(`ws://localhost:${server.address().port}/ws`);

    const [hello, greeting] = await waitFor(socket, 2);
    assert.equal(hello.type, 'hello');
    assert.equal(greeting.type, 'bot_message');
    assert.equal(greeting.payload.text, 'Hi, I am Chef Luigi!');

    const afterReset = waitFor(socket, 2);
    socket.send(JSON.stringify({ type: 'reset', payload: {} }));
    const [resetDone, greetingAgain] = await afterReset;
    assert.equal(resetDone.type, 'reset_done');
    assert.equal(greetingAgain.payload.text, 'Hi, I am Chef Luigi!');

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});