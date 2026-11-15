import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { GREETING, openChat, startServer } from './helpers/liveChat.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.stop());

test('a full chat: greeting, preferences, recipe, every cooking step and closing', async () => {
  const chat = openChat(server.url);
  await chat.waitFor((s) => s.messages.length === 1, 'the greeting');
  assert.equal(chat.lastBot().text, GREETING);

  assert.equal(await chat.send('Indian'), 'Noted Indian.');
  assert.equal(await chat.send('vegan'), 'Noted vegan.');

  assert.match(await chat.send('sounds good'), /^Lentil curry it is! Step 1\/3: Do the prep\. How did the prep go\?$/);
  assert.deepEqual(chat.lastBot().recipe, {
    title: 'Lentil curry',
    ingredients: ['200 g lentils', '1 onion'],
    steps: ['Do the prep.', 'Do the cook.', 'Do the plate.'],
  });

  assert.match(await chat.send('done'), /Step 2\/3: Do the cook\./);
  assert.match(await chat.send('done'), /Step 3\/3: Do the plate\./);
  assert.equal(await chat.send('done'), 'Recipe complete! Dessert?');

  const { messages } = chat.state;
  assert.equal(messages.length, 13);
  assert.deepEqual(messages.slice(0, 4).map((m) => m.sender), ['bot', 'user', 'bot', 'user']);
  assert.ok(messages.every((m) => !Number.isNaN(Date.parse(m.timestamp))), 'every message has a real timestamp');
  chat.client.disconnect();
});
