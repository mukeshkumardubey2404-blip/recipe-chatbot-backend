// @ts-check

import { useCallback, useEffect, useRef, useState } from 'react';
import useChatSession, { CONNECTION_STATUS } from './useChatSession.js';
import { createSocketClient } from '../services/socketClient.js';
import { parseServerMessage, serializeReset, serializeUserMessage } from '../services/chatSessionAdapter.js';

/** @param {unknown} error */
function errorMessage(error) {
  return error instanceof Error ? error.message : 'An unexpected chat error occurred';
}

/** @typedef {{ kind: 'clarification' | 'restart', message: string }} FallbackState */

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
  const [fallbackNotice, setFallbackNotice] = useState(/** @type {FallbackState | null} */ (null));
  const [errorType, setErrorType] = useState('generic');

  useEffect(() => {
    let active = true;
    let hadConnectionError = false;
    const client = createSocketClient({
      onOpen: () => {
        if (active) {
          hadConnectionError = false;
          setErrorType('generic');
          // Wait for hello so a reconnected socket cannot send with an old session ID.
          setConnectionStatus(CONNECTION_STATUS.CONNECTING);
        }
      },
      onMessage: (messageEvent) => {
        if (!active) return;

        try {
          const event = parseServerMessage(messageEvent.data);
          switch (event.type) {
            case 'hello':
              setPendingReplies(0);
              setFallbackNotice(null);
              startSession(event.sessionId);
              break;
            case 'bot_message':
              setPendingReplies((count) => Math.max(0, count - 1));
              setFallbackNotice(event.message.notice
                ? { kind: event.message.notice, message: event.message.text }
                : null);
              setErrorType('generic');
              setConnectionStatus(CONNECTION_STATUS.CONNECTED);
              if (event.message.notice === 'restart') resetSession();
              addMessage(event.message);
              break;
            case 'reset_done':
              setPendingReplies(0);
              setFallbackNotice(null);
              resetSession();
              break;
            case 'error':
              setPendingReplies((count) => Math.max(0, count - 1));
              setFallbackNotice(null);
              setErrorType(event.code === 'timeout' ? 'timeout'
                : event.code === 'provider_error' ? 'provider' : 'generic');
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
          setFallbackNotice(null);
          setErrorType('disconnected');
          setConnectionStatus(CONNECTION_STATUS.DISCONNECTED);
          if (!hadConnectionError) {
            reportError('Chat connection closed. Try again to reconnect.');
          }
        }
      },
      onError: () => {
        if (active) {
          hadConnectionError = true;
          setPendingReplies(0);
          setFallbackNotice(null);
          setErrorType('disconnected');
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
      setFallbackNotice(null);
      setErrorType('generic');
      setConnectionStatus(CONNECTION_STATUS.CONNECTED);
      setPendingReplies((count) => count + 1);
    } catch (sendError) {
      reportError(errorMessage(sendError));
      throw sendError;
    }
  }, [addMessage, connectionStatus, reportError, sessionId, setConnectionStatus]);

  const retryConnection = useCallback(() => {
    try {
      if (!clientRef.current) throw new Error('Chat connection is unavailable');
      setFallbackNotice(null);
      setErrorType('generic');
      setConnectionStatus(CONNECTION_STATUS.CONNECTING);
      clientRef.current.disconnect();
      clientRef.current.connect();
    } catch (connectionError) {
      setErrorType('disconnected');
      reportConnectionError(errorMessage(connectionError));
    }
  }, [reportConnectionError, setConnectionStatus]);

  const restartChat = useCallback(() => {
    try {
      if (connectionStatus !== CONNECTION_STATUS.CONNECTED || !clientRef.current) {
        throw new Error('Chat is not connected');
      }
      clientRef.current.send(serializeReset());
      setFallbackNotice(null);
      setPendingReplies(0);
    } catch (resetError) {
      reportError(errorMessage(resetError));
    }
  }, [connectionStatus, reportError]);

  const clarifyPrompt = useCallback(() => setFallbackNotice(null), []);

  return {
    messages,
    connectionStatus,
    error,
    errorType,
    sendMessage,
    retryConnection,
    restartChat,
    clarifyPrompt,
    fallbackMessage: fallbackNotice?.message ?? null,
    fallbackKind: fallbackNotice?.kind ?? null,
    showFallback: fallbackNotice !== null,
    isThinking: pendingReplies > 0,
    canSend: connectionStatus === CONNECTION_STATUS.CONNECTED && sessionId !== null,
  };
}
