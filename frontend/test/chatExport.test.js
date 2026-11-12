import assert from 'node:assert/strict';
import { test } from 'node:test';
import { downloadChat } from '../src/services/chatExport.js';

/** @param {Array<{ sender: string, text: string, timestamp: string, [key: string]: unknown }>} messages */
async function captureDownload(messages) {
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let file;
  let clicked = false;
  let appended = false;
  let removed = false;
  let revoked;
  const link = {
    href: '',
    download: '',
    click() {
      assert.equal(appended, true);
      assert.equal(removed, false);
      clicked = true;
    },
    remove() { removed = true; },
  };

  try {
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag, 'a');
        return link;
      },
      body: {
        appendChild(element) {
          assert.equal(element, link);
          appended = true;
        },
      },
    };
    URL.createObjectURL = (blob) => {
      file = blob;
      return 'blob:chat-test';
    };
    URL.revokeObjectURL = (url) => { revoked = url; };

    downloadChat(messages);
    assert.equal(clicked, true);
    assert.equal(removed, true);
    assert.equal(link.download, 'chat-history.json');
    assert.equal(revoked, undefined, 'the download URL should survive the click');
    assert.equal(file.type, 'application/json');

    const history = JSON.parse(await file.text());
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(revoked, 'blob:chat-test');
    return history;
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
}

test('chat export downloads only the required fields, including Unicode and multiline text', async () => {
  const history = await captureDownload([
    { sender: 'user', text: 'Tomatoes\n🍅', timestamp: '2026-11-12T10:00:00.000Z', secret: 'omit me' },
    { sender: 'bot', text: 'Try pasta', timestamp: '2026-11-12T10:00:01.000Z' },
  ]);

  assert.deepEqual(history, [
    { sender: 'user', text: 'Tomatoes\n🍅', timestamp: '2026-11-12T10:00:00.000Z' },
    { sender: 'bot', text: 'Try pasta', timestamp: '2026-11-12T10:00:01.000Z' },
  ]);
  assert.deepEqual(await captureDownload([]), []);
});
