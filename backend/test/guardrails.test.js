import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';
import { parseClientEvent } from '../src/protocol/validate.js';

// Waits until `count` messages have arrived and returns them as a list.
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

async function start(detectIntent) {
    const server = createServer({ questions: ['cuisine'], detectIntent });
    await new Promise((resolve) => server.listen(0, resolve));
    const socket = new WebSocket(`ws://localhost:${server.address().port}/ws`);
    const [hello] = await waitFor(socket, 1);
    return { server, socket, sessionId: hello.payload.sessionId };
}

async function stop(server, socket) {
    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
}

function say(socket, payload) {
    socket.send(JSON.stringify({ type: 'user_message', payload }));
}

const okAI = async () => ({ understood: true, slots: {}, reply: 'ok' });

test('validate keeps an optional id and sessionId and rejects a bad id', () => {
    const good = parseClientEvent('{"type":"user_message","payload":{"text":"hi","id":"m1","sessionId":"s1"}}');
    assert.deepEqual(good.event.payload, { text: 'hi', id: 'm1', sessionId: 's1' });

    const bad = parseClientEvent('{"type":"user_message","payload":{"text":"hi","id":5}}');
    assert.equal(bad.error, 'bad_id');
});

test('a message for another session is rejected', async () => {
    const { server, socket } = await start(okAI);

    const answer = waitFor(socket, 1);
    say(socket, { text: 'italian', sessionId: 'someone-else' });
    const [msg] = await answer;
    assert.equal(msg.type, 'error');
    assert.equal(msg.payload.code, 'session_mismatch');

    await stop(server, socket);
});

test('the same message id is only answered once', async () => {
    const { server, socket, sessionId } = await start(okAI);

    const first = waitFor(socket, 1);
    say(socket, { text: 'italian', id: 'm1', sessionId });
    assert.equal((await first)[0].type, 'bot_message');

    const second = waitFor(socket, 1);
    say(socket, { text: 'italian', id: 'm1', sessionId });
    assert.equal((await second)[0].payload.code, 'duplicate_id');

    await stop(server, socket);
});

test('a second message while the AI is still thinking gets a busy error', async () => {
    let finish;
    const slowAI = () => new Promise((resolve) => {
        finish = () => resolve({ understood: true, slots: {}, reply: 'ok' });
    });
    const { server, socket } = await start(slowAI);

    const answers = waitFor(socket, 2);
    say(socket, { text: 'first' });
    say(socket, { text: 'second' });
    setTimeout(() => finish(), 50);
    const [busy, reply] = await answers;

    assert.equal(busy.payload.code, 'busy');
    assert.equal(reply.payload.text, 'ok');

    await stop(server, socket);
});