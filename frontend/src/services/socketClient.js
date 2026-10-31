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
 */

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
  } = options;

  if (typeof WebSocketImpl !== 'function') {
    throw new Error('WebSocket is not available in this environment');
  }

  /** @type {WebSocket | null} */
  let socket = null;

  function connect() {
    if (socket && socket.readyState < WebSocketImpl.CLOSING) {
      return socket;
    }

    const socketUrl = url ?? createWebSocketUrl(globalThis.location);
    const connection = new WebSocketImpl(socketUrl);
    socket = connection;

    connection.addEventListener('open', (event) => {
      if (socket === connection) onOpen?.(event);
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
      }
    });

    return connection;
  }

  function disconnect() {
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
