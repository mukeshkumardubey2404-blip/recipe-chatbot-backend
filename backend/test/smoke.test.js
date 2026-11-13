import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';

test('one server serves the UI, health and the WebSocket, and handles bad input', async () => {
    // a fake "built frontend" so the test does not need npm run build
    const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<h1>Recipe Bot UI</h1>');

    const server = createServer({ staticDir });
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;

    // 1. health
    const health = await fetch(`http://localhost:${port}/health`);
    assert.equal((await health.json()).status, 'ok');

    // 2. static UI on the same host
    const page = await fetch(`http://localhost:${port}/`);
    assert.ok((await page.text()).includes('Recipe Bot UI'));

    // 3. WebSocket upgrade on the same host
    const socket = new WebSocket(`ws://localhost:${port}/ws`);
    const hello = await new Promise((resolve) => socket.once('message', (d) => resolve(JSON.parse(d.toString()))));
    assert.equal(hello.type, 'hello');

    // 4. bad input gets an error event, and the server keeps running
    socket.send('this is not json');
    const error = await new Promise((resolve) => {
        socket.on('message', (d) => {
            const msg = JSON.parse(d.toString());
            if (msg.type === 'error') resolve(msg);
        });
    });
    assert.equal(error.type, 'error');
    assert.equal((await fetch(`http://localhost:${port}/health`)).status, 200);

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(staticDir, { recursive: true });
});