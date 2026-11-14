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


function fakeTimers() {
  const timers = [];
  return {
    timers,
    setTimer: (fn, delay) => timers.push({ fn, delay }) - 1,
    clearTimer: (id) => { if (timers[id]) timers[id].fn = null; },
    runNext: () => timers.find((t) => t.fn)?.fn(),
  };
}

test('an unexpected close reconnects with growing delays', () => {
  const t = fakeTimers();
  const sockets = [];
  const retries = [];
  class TrackedSocket extends FakeWebSocket {
    constructor(url) { super(url); sockets.push(this); }
  }
  const client = createSocketClient({
    url: 'ws://example.com/ws',
    WebSocketImpl: TrackedSocket,
    retryDelays: [100, 200],
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
    onReconnecting: (attempt, delay) => retries.push([attempt, delay]),
  });

  client.connect();
  sockets[0].emit('close', { code: 1006 });
  t.timers[0].fn();
  sockets[1].emit('close', { code: 1006 });
  t.timers[1].fn();
  sockets[2].emit('close', { code: 1006 });

  assert.equal(sockets.length, 3);
  assert.deepEqual(retries, [[1, 100], [2, 200]]);
  assert.equal(t.timers.length, 2);
});

test('a successful reconnect resets the retry delays', () => {
  const t = fakeTimers();
  const sockets = [];
  const retries = [];
  class TrackedSocket extends FakeWebSocket {
    constructor(url) { super(url); sockets.push(this); }
  }
  const client = createSocketClient({
    url: 'ws://example.com/ws',
    WebSocketImpl: TrackedSocket,
    retryDelays: [100, 200],
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
    onReconnecting: (attempt, delay) => retries.push([attempt, delay]),
  });

  client.connect();
  sockets[0].emit('close', { code: 1006 });
  t.runNext();
  sockets[1].emit('open', {});
  sockets[1].emit('close', { code: 1006 });

  assert.deepEqual(retries, [[1, 100], [1, 100]]);
});

test('normal closes, blocked origins and disconnect do not reconnect', () => {
  const t = fakeTimers();
  const sockets = [];
  class TrackedSocket extends FakeWebSocket {
    constructor(url) { super(url); sockets.push(this); }
  }
  const client = createSocketClient({
    url: 'ws://example.com/ws',
    WebSocketImpl: TrackedSocket,
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });

  client.connect();
  sockets[0].emit('close', { code: 1000 });
  client.connect();
  sockets[1].emit('close', { code: 1008 });
  client.connect();
  sockets[2].emit('close', { code: 1006 });
  client.disconnect();
  t.timers.forEach((timer) => timer.fn?.());

  assert.equal(sockets.length, 3);
});
