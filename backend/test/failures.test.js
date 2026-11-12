import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';

async function startServer(options) {
    const server = createServer(options);
    await new Promise((resolve) => server.listen(0, resolve));
    return { server, url: `ws://localhost:${server.address().port}/ws` };
}

function nextMessage(socket) {
    return new Promise((resolve) => {
        socket.once('message', (data) => resolve(JSON.parse(data.toString())));
    });
}

async function say(socket, text) {
    socket.send(JSON.stringify({ type: 'user_message', payload: { text } }));
    return nextMessage(socket);
}

const FALLBACK = { unknownReply: 'Rephrase please', maxFailures: 3, restartMessage: 'Starting over!' };

test('a crashing detectIntent sends the fallback reply instead of breaking the socket', async () => {
    const { server, url } = await startServer({
        questions: ['cuisine'],
        fallback: FALLBACK,
        detectIntent: async () => { throw new Error('API down'); },
    });
    const socket = new WebSocket(url);
    await nextMessage(socket);

    const reply = await say(socket, 'hi');
    assert.equal(reply.type, 'bot_message');
    assert.equal(reply.payload.text, 'Rephrase please');

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('restarts the chat after maxFailures failed turns in a row', async () => {
    const { server, url } = await startServer({
        questions: ['cuisine'],
        fallback: FALLBACK,
        detectIntent: async () => ({ understood: false, slots: {}, reply: 'Huh?' }),
    });
    const socket = new WebSocket(url);
    await nextMessage(socket);

    assert.equal((await say(socket, 'a')).payload.text, 'Huh?');
    assert.equal((await say(socket, 'b')).payload.text, 'Huh?');
    assert.equal((await say(socket, 'c')).payload.text, 'Starting over!');
    assert.equal((await say(socket, 'd')).payload.text, 'Huh?');

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('an understood turn resets the failure counter', async () => {
    const { server, url } = await startServer({
        questions: ['cuisine', 'diet'],
        fallback: FALLBACK,
        detectIntent: async (text) => text === 'italian'
            ? { understood: true, slots: { cuisine: 'italian' }, reply: 'Great!' }
            : { understood: false, slots: {}, reply: 'Huh?' },
    });
    const socket = new WebSocket(url);
    await nextMessage(socket);

    await say(socket, 'x');
    await say(socket, 'y');
    assert.equal((await say(socket, 'italian')).payload.text, 'Great!');
    assert.equal((await say(socket, 'z')).payload.text, 'Huh?');

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('detectIntent receives earlier messages as history', async () => {
    let seen;
    const { server, url } = await startServer({
        questions: ['cuisine'],
        fallback: FALLBACK,
        detectIntent: async (text, state) => { seen = state.history; return { understood: true, slots: {}, reply: 'ok' }; },
    });
    const socket = new WebSocket(url);
    await nextMessage(socket);

    await say(socket, 'first');
    await say(socket, 'second');
    assert.deepEqual(seen.map((m) => [m.sender, m.text]), [['user', 'first'], ['bot', 'ok']]);

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('closing the page while the AI is answering does not crash the server', async () => {
    let finish;
    const { server, url } = await startServer({
        questions: ['cuisine'],
        fallback: FALLBACK,
        detectIntent: () => new Promise((resolve) => { finish = resolve; }),
    });
    const crashes = [];
    const onCrash = (err) => crashes.push(err);
    process.on('unhandledRejection', onCrash);

    const socket = new WebSocket(url);
    await nextMessage(socket);
    socket.send(JSON.stringify({ type: 'user_message', payload: { text: 'hi' } }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    socket.close();
    await new Promise((resolve) => socket.once('close', resolve));

    finish({ understood: true, slots: {}, reply: 'too late' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    process.off('unhandledRejection', onCrash);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    assert.deepEqual(crashes.map((err) => err.message), []);
});

test('restarts after maxNoProgress understood turns that fill no question', async () => {
    const { server, url } = await startServer({
        questions: ['cuisine'],
        fallback: { ...FALLBACK, maxNoProgress: 3 },
        detectIntent: async () => ({ understood: true, intent: 'question', slots: {}, reply: 'Sure!' }),
    });
    const socket = new WebSocket(url);
    await nextMessage(socket);

    assert.equal((await say(socket, 'a')).payload.text, 'Sure!');
    assert.equal((await say(socket, 'b')).payload.text, 'Sure!');
    assert.equal((await say(socket, 'c')).payload.text, 'Starting over!');

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('a saved answer resets the no-progress counter', async () => {
    let turn = 0;
    const { server, url } = await startServer({
        questions: ['cuisine', 'diet'],
        fallback: { ...FALLBACK, maxNoProgress: 2 },
        detectIntent: async () => {
            turn += 1;
            return { understood: true, intent: 'answer', slots: turn === 2 ? { cuisine: 'thai' } : {}, reply: 'turn ' + turn };
        },
    });
    const socket = new WebSocket(url);
    await nextMessage(socket);

    assert.equal((await say(socket, 'a')).payload.text, 'turn 1');
    assert.equal((await say(socket, 'b')).payload.text, 'turn 2');
    assert.equal((await say(socket, 'c')).payload.text, 'turn 3');

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('questions after all answers are in never trigger the no-progress restart', async () => {
    let turn = 0;
    const { server, url } = await startServer({
        questions: ['cuisine'],
        fallback: { ...FALLBACK, maxNoProgress: 2 },
        detectIntent: async (text, state) => {
            turn += 1;
            return { understood: true, intent: 'question', slots: state.missing.length ? { cuisine: 'thai' } : {}, reply: 'turn ' + turn };
        },
    });
    const socket = new WebSocket(url);
    await nextMessage(socket);

    for (let i = 1; i <= 4; i++) {
        assert.equal((await say(socket, 'q' + i)).payload.text, 'turn ' + i);
    }

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});
