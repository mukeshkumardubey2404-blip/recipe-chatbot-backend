import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';

async function start(options) {
    const server = createServer(options);
    await new Promise((resolve) => server.listen(0, resolve));
    return { server, url: `ws://localhost:${server.address().port}/ws` };
}

// returns a function that gives the next message from the server
function inbox(socket) {
    const messages = [];
    const waiting = [];
    socket.on('message', (raw) => {
        const message = JSON.parse(raw.toString());
        const resolve = waiting.shift();
        if (resolve) resolve(message); else messages.push(message);
    });
    return () => messages.length
        ? Promise.resolve(messages.shift())
        : new Promise((resolve) => waiting.push(resolve));
}

const closeCode = (socket) => new Promise((resolve) => socket.once('close', (code) => resolve(code)));

test('a browser from another website is disconnected', async () => {
    const { server, url } = await start({});
    const socket = new WebSocket(url, { origin: 'https://evil.example' });
    assert.equal(await closeCode(socket), 1008);
    await new Promise((resolve) => server.close(resolve));
});

test('the Vite dev origin is allowed', async () => {
    const { server, url } = await start({});
    const socket = new WebSocket(url, { origin: 'http://localhost:5173' });
    const next = inbox(socket);
    assert.equal((await next()).type, 'hello');
    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('extra chats are refused when the session limit is reached', async () => {
    const { server, url } = await start({ limits: { maxSessions: 1 } });
    const first = new WebSocket(url);
    const next = inbox(first);
    assert.equal((await next()).type, 'hello');

    const second = new WebSocket(url);
    assert.equal(await closeCode(second), 1013);

    first.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('too many messages in a short time get a rate_limited error', async () => {
    const { server, url } = await start({ limits: { maxMessages: 2, windowMs: 60000 } });
    const socket = new WebSocket(url);
    const next = inbox(socket);
    assert.equal((await next()).type, 'hello');

    socket.send('not json');
    socket.send('not json');
    socket.send('not json');
    assert.equal((await next()).type, 'error');
    assert.equal((await next()).type, 'error');
    assert.equal((await next()).payload.code, 'rate_limited');

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});

test('a message bigger than 16 KB closes the socket', async () => {
    const { server, url } = await start({});
    const socket = new WebSocket(url);
    const next = inbox(socket);
    assert.equal((await next()).type, 'hello');
    socket.send(JSON.stringify({ type: 'user_message', payload: { text: 'a'.repeat(20 * 1024) } }));
    assert.equal(await closeCode(socket), 1009);
    await new Promise((resolve) => server.close(resolve));
});
