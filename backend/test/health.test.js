import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from '../src/app.js';

let server;
let baseUrl;

before(async () => {
    server = createServer();
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://localhost:${server.address().port}`;
})

after(() => new Promise((resolve) => server.close(resolve)));

test('health route answers with status ok', async () => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptime,  'number');
    assert.ok(body.uptime >=0);
});