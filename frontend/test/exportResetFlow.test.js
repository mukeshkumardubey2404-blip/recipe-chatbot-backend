import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { GREETING, openChat, startServer } from './helpers/liveChat.js';
import { serializeReset } from '../src/services/chatSessionAdapter.js';
import { downloadChat } from '../src/services/chatExport.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.stop());

test('export saves the chat as it was shown, and reset starts over with a greeting', async () => {
  const chat = openChat(server.url);
  await chat.waitFor((s) => s.messages.length === 1, 'the greeting');
  await chat.send('Thai');

  const originalDocument = globalThis.document;
  const originalCreate = URL.createObjectURL;
  let file;
  try {
    globalThis.document = {
      createElement: () => ({ click() {}, remove() {} }),
      body: { appendChild() {} },
    };
    URL.createObjectURL = (blob) => { file = blob; return 'blob:flow'; };
    downloadChat(chat.state.messages);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    URL.createObjectURL = originalCreate;
  }
  const exported = JSON.parse(await file.text());
  assert.deepEqual(exported.map((m) => m.text), [GREETING, 'Thai', 'Noted Thai.']);

  chat.client.send(serializeReset());
  await chat.waitFor((s) => s.messages.length === 1 && s.messages[0].text === GREETING, 'a fresh greeting after reset');
  assert.equal(await chat.send('Greek'), 'Noted Greek.', 'the bot starts with the first question again');
  chat.client.disconnect();
});
