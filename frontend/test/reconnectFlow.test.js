import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { GREETING, openChat, startServer } from './helpers/liveChat.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.stop());

test('bad input shows a server error and keeps the chat, and a dropped connection comes back with the history', async () => {
  const chat = openChat(server.url);
  await chat.waitFor((s) => s.messages.length === 1, 'the greeting');
  await chat.send('Mexican');

  chat.client.send('{ not json');
  await chat.waitFor((s) => s.error !== null, 'the server error');
  assert.equal(chat.state.messages.length, 3, 'the error is not added to the chat');

  const oldSession = chat.state.sessionId;
  server.dropConnections();
  await chat.waitFor((s) => s.sessionId && s.sessionId !== oldSession, 'the reconnect');
  await chat.waitFor((s) => s.messages.at(-1).text === GREETING, 'the new greeting');

  assert.deepEqual(chat.state.messages.map((m) => m.text), [GREETING, 'Mexican', 'Noted Mexican.', GREETING]);
  assert.equal(chat.state.error, null);
  chat.client.disconnect();
});
