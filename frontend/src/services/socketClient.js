// @ts-check

/**
 * @typedef {{ protocol: string, host: string }} LocationLike
 *
 * @typedef {object} SocketClientOptions
 * @property {string} [url]
 * @property {typeof WebSocket} [WebSocketImpl]
 * @property {(event: Event) => void} [onOpen]
 * @property {(event: MessageEvent) => void} [onMessage]
 * @property {(event: CloseEvent) => void} [onClose]
 * @property {(event: Event) => void} [onError]
 * @property {(attempt: number, delay: number) => void} [onReconnecting]
 * @property {number[]} [retryDelays]
 * @property {typeof setTimeout} [setTimer]
 * @property {typeof clearTimeout} [clearTimer]
 */

// closes the client should not retry: normal close and blocked origin
const NO_RETRY_CODES = [1000, 1008];

/**
 * @param {LocationLike} locationLike
 * @returns {string}
 */
export function createWebSocketUrl(locationLike) {
  if (!locationLike?.host) {
    throw new Error('A page host is required to create the WebSocket URL');
  }

  if (locationLike.protocol === 'https:') {
    return `wss://${locationLike.host}/ws`;
  }

  if (locationLike.protocol === 'http:') {
    return `ws://${locationLike.host}/ws`;
  }

  throw new Error(`Unsupported page protocol: ${locationLike.protocol}`);
}

/**
 * @param {SocketClientOptions} [options]
 */
export function createSocketClient(options = {}) {
  const {
    url,
    WebSocketImpl = globalThis.WebSocket,
    onOpen,
    onMessage,
    onClose,
    onError,
    onReconnecting,
    retryDelays = [1000, 2000, 4000, 8000, 15000],
    setTimer = globalThis.setTimeout,
    clearTimer = globalThis.clearTimeout,
  } = options;

  if (typeof WebSocketImpl !== 'function') {
    throw new Error('WebSocket is not available in this environment');
  }

  /** @type {WebSocket | null} */
  let socket = null;
  let stopped = false;
  let attempts = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let retryTimer = null;

  /** @param {CloseEvent} event */
  function scheduleRetry(event) {
    if (stopped || NO_RETRY_CODES.includes(event?.code) || attempts >= retryDelays.length) return;
    const delay = retryDelays[attempts++];
    onReconnecting?.(attempts, delay);
    retryTimer = setTimer(() => {
      retryTimer = null;
      open();
    }, delay);
  }

  function open() {
    if (socket && socket.readyState < WebSocketImpl.CLOSING) {
      return socket;
    }

    const socketUrl = url ?? createWebSocketUrl(globalThis.location);
    const connection = new WebSocketImpl(socketUrl);
    socket = connection;

    connection.addEventListener('open', (event) => {
      if (socket !== connection) return;
      attempts = 0;
      onOpen?.(event);
    });
    connection.addEventListener('message', (event) => {
      if (socket === connection) onMessage?.(event);
    });
    connection.addEventListener('error', (event) => {
      if (socket === connection) onError?.(event);
    });
    connection.addEventListener('close', (event) => {
      if (socket === connection) {
        socket = null;
        onClose?.(event);
        scheduleRetry(event);
      }
    });

    return connection;
  }

  function connect() {
    stopped = false;
    return open();
  }

  function disconnect() {
    stopped = true;
    if (retryTimer !== null) clearTimer(retryTimer);
    retryTimer = null;
    if (socket && socket.readyState < WebSocketImpl.CLOSING) {
      socket.close(1000);
    }
  }

  /** @param {string} serializedMessage */
  function send(serializedMessage) {
    if (!socket || socket.readyState !== WebSocketImpl.OPEN) {
      throw new Error('Cannot send while the WebSocket is not open');
    }

    if (typeof serializedMessage !== 'string') {
      throw new TypeError('WebSocket messages must be serialized strings');
    }

    socket.send(serializedMessage);
  }

  function getReadyState() {
    return socket?.readyState ?? WebSocketImpl.CLOSED;
  }

  return { connect, disconnect, send, getReadyState };
}
