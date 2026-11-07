// @ts-check

import { useCallback, useEffect, useRef, useState } from 'react';
import useChatSession, { CONNECTION_STATUS } from './useChatSession.js';
import { createSocketClient } from '../services/socketClient.js';
import { parseServerMessage, serializeUserMessage } from '../services/chatSessionAdapter.js';

/** @param {unknown} error */
function errorMessage(error) {
  return error instanceof Error ? error.message : 'An unexpected chat error occurred';
}

export default function useChatConnection() {
  const {
    messages,
    connectionStatus,
    sessionId,
    error,
    setConnectionStatus,
    startSession,
    addMessage,
    resetSession,
    reportError,
    reportConnectionError,
  } = useChatSession();

  /** @type {import('react').RefObject<ReturnType<typeof createSocketClient> | null>} */
  const clientRef = useRef(null);
  const [pendingReplies, setPendingReplies] = useState(0);

  useEffect(() => {
    let active = true;
    const client = createSocketClient({
      onOpen: () => {
        if (active) setConnectionStatus(CONNECTION_STATUS.CONNECTED);
      },
      onMessage: (messageEvent) => {
        if (!active) return;

        try {
          const event = parseServerMessage(messageEvent.data);
          switch (event.type) {
            case 'hello':
              setPendingReplies(0);
              startSession(event.sessionId);
              break;
            case 'bot_message':
              setPendingReplies((count) => Math.max(0, count - 1));
              addMessage(event.message);
              break;
            case 'reset_done':
              setPendingReplies(0);
              resetSession();
              break;
            case 'error':
              setPendingReplies((count) => Math.max(0, count - 1));
              reportError(event.message);
              break;
          }
        } catch (messageError) {
          setPendingReplies(0);
          reportError(errorMessage(messageError));
        }
      },
      onClose: () => {
        if (active) {
          setPendingReplies(0);
          setConnectionStatus(CONNECTION_STATUS.DISCONNECTED);
        }
      },
      onError: () => {
        if (active) {
          setPendingReplies(0);
          reportConnectionError('WebSocket connection failed');
        }
      },
    });

    clientRef.current = client;
    setConnectionStatus(CONNECTION_STATUS.CONNECTING);
    try {
      client.connect();
    } catch (connectionError) {
      reportConnectionError(errorMessage(connectionError));
    }

    return () => {
      active = false;
      client.disconnect();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [addMessage, reportConnectionError, reportError, resetSession, setConnectionStatus, startSession]);

  /** @param {string} text */
  const sendMessage = useCallback((text) => {
    try {
      if (connectionStatus !== CONNECTION_STATUS.CONNECTED || !sessionId) {
        throw new Error('Chat is not connected');
      }

      const serialized = serializeUserMessage(text);
      if (!clientRef.current) {
        throw new Error('Chat is not connected');
      }

      clientRef.current.send(serialized);
      // The server sends only bot replies, so the user message is added locally.
      addMessage({ sender: 'user', text: text.trim(), timestamp: new Date().toISOString() });
      setPendingReplies((count) => count + 1);
    } catch (sendError) {
      reportError(errorMessage(sendError));
      throw sendError;
    }
  }, [addMessage, connectionStatus, reportError, sessionId]);

  return {
    messages,
    connectionStatus,
    error,
    sendMessage,
    isThinking: pendingReplies > 0,
    canSend: connectionStatus === CONNECTION_STATUS.CONNECTED && sessionId !== null,
  };
}
