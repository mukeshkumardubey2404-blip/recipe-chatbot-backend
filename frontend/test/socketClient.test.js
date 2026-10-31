import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSocketClient, createWebSocketUrl } from '../src/services/socketClient.js';

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  constructor(url) {
    this.url = url;
    this.readyState = FakeWebSocket.CONNECTING;
    this.listeners = new Map();
    this.sent = [];
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  emit(type, event) {
    if (type === 'open') this.readyState = FakeWebSocket.OPEN;
    if (type === 'close') this.readyState = FakeWebSocket.CLOSED;
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  send(message) {
    this.sent.push(message);
  }

  close(code) {
    this.closeCode = code;
    this.readyState = FakeWebSocket.CLOSING;
  }
}

test('WebSocket URLs follow the page protocol and host', () => {
  assert.equal(createWebSocketUrl({ protocol: 'http:', host: 'localhost:5173' }), 'ws://localhost:5173/ws');
  assert.equal(createWebSocketUrl({ protocol: 'https:', host: 'example.com' }), 'wss://example.com/ws');
  assert.throws(() => createWebSocketUrl({ protocol: 'file:', host: 'example.com' }), /Unsupported/);
});

test('one active socket handles native events and sends only while open', () => {
  const received = [];
  const client = createSocketClient({
    url: 'ws://example.com/ws',
    WebSocketImpl: FakeWebSocket,
    onOpen: (event) => received.push(['open', event]),
    onMessage: (event) => received.push(['message', event]),
    onError: (event) => received.push(['error', event]),
    onClose: (event) => received.push(['close', event]),
  });

  assert.equal(client.getReadyState(), FakeWebSocket.CLOSED);
  assert.throws(() => client.send('early'), /not open/);
  const socket = client.connect();
  assert.equal(client.connect(), socket);
  assert.throws(() => client.send('early'), /not open/);

  const openEvent = { type: 'open' };
  const messageEvent = { data: 'reply' };
  const errorEvent = { type: 'error' };
  const closeEvent = { code: 1000 };
  socket.emit('open', openEvent);
  assert.equal(client.connect(), socket);
  client.send('hello');
  assert.deepEqual(socket.sent, ['hello']);
  socket.emit('message', messageEvent);
  socket.emit('error', errorEvent);
  client.disconnect();
  assert.equal(socket.closeCode, 1000);
  assert.throws(() => client.send('late'), /not open/);
  socket.emit('close', closeEvent);

  assert.equal(client.getReadyState(), FakeWebSocket.CLOSED);
  assert.deepEqual(received, [
    ['open', openEvent],
    ['message', messageEvent],
    ['error', errorEvent],
    ['close', closeEvent],
  ]);
});

test('reconnecting after disconnect ignores late events from the old socket', () => {
  const received = [];
  const client = createSocketClient({
    url: 'ws://example.com/ws',
    WebSocketImpl: FakeWebSocket,
    onMessage: (event) => received.push(['message', event]),
    onError: (event) => received.push(['error', event]),
    onClose: (event) => received.push(['close', event]),
  });

  const oldSocket = client.connect();
  client.disconnect();
  const newSocket = client.connect();
  assert.notEqual(newSocket, oldSocket);
  assert.equal(client.getReadyState(), FakeWebSocket.CONNECTING);

  oldSocket.emit('message', { data: 'stale' });
  oldSocket.emit('error', { type: 'error' });
  oldSocket.emit('close', { code: 1000 });
  assert.deepEqual(received, []);
  assert.equal(client.getReadyState(), FakeWebSocket.CONNECTING);

  newSocket.emit('close', { code: 1000 });
  assert.deepEqual(received, [['close', { code: 1000 }]]);
});
