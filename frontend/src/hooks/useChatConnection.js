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
    reconnectSession,
    addMessage,
    resetSession,
    reportError,
    reportConnectionError,
  } = useChatSession();

  /** @type {import('react').RefObject<ReturnType<typeof createSocketClient> | null>} */
  const clientRef = useRef(null);
  const inFlightRef = useRef(false);
  const resetPendingRef = useRef(false);
  const sessionIdRef = useRef(/** @type {string | null} */ (null));
  const lostReplyRef = useRef(false);
  const [pendingReplies, setPendingReplies] = useState(0);
  const [fallbackNotice, setFallbackNotice] = useState(/** @type {FallbackState | null} */ (null));
  const [errorType, setErrorType] = useState('generic');
  const [isResetting, setIsResetting] = useState(false);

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
              inFlightRef.current = false;
              resetPendingRef.current = false;
              setPendingReplies(0);
              setFallbackNotice(null);
              setIsResetting(false);
              if (sessionIdRef.current && sessionIdRef.current !== event.sessionId) {
                reconnectSession(event.sessionId);
                addMessage({
                  sender: 'bot',
                  text: lostReplyRef.current
                    ? 'Connection restored, so the chat starts over. Your last message was not answered, please send it again.'
                    : 'Connection restored, so the chat starts over. Your earlier messages stay above.',
                  timestamp: new Date().toISOString(),
                });
              } else {
                startSession(event.sessionId);
              }
              sessionIdRef.current = event.sessionId;
              lostReplyRef.current = false;
              break;
            case 'bot_message':
              setFallbackNotice(event.message.notice
                ? { kind: event.message.notice, message: event.message.text }
                : null);
              setErrorType('generic');
              setConnectionStatus(CONNECTION_STATUS.CONNECTED);
              if (event.message.notice === 'restart') resetSession();
              if (resetPendingRef.current) break;
              inFlightRef.current = false;
              setPendingReplies(0);
              addMessage(event.message);
              break;
            case 'reset_done':
              inFlightRef.current = false;
              resetPendingRef.current = false;
              setPendingReplies(0);
              setFallbackNotice(null);
              setIsResetting(false);
              resetSession();
              break;
            case 'error':
              setFallbackNotice(null);
              setErrorType(event.code === 'timeout' ? 'timeout'
                : event.code === 'provider_error' ? 'provider' : 'generic');
              inFlightRef.current = false;
              resetPendingRef.current = false;
              setPendingReplies(0);
              setIsResetting(false);
              reportError(event.message);
              break;
          }
        } catch (messageError) {
          inFlightRef.current = false;
          resetPendingRef.current = false;
          setPendingReplies(0);
          setIsResetting(false);
          reportError(errorMessage(messageError));
        }
      },
      onClose: () => {
        if (active) {
          if (inFlightRef.current) lostReplyRef.current = true;
          inFlightRef.current = false;
          resetPendingRef.current = false;
          setPendingReplies(0);
          setIsResetting(false);
          setFallbackNotice(null);
          setErrorType('disconnected');
          setConnectionStatus(CONNECTION_STATUS.DISCONNECTED);
          if (!hadConnectionError) {
            reportError('Chat connection closed. Try again to reconnect.');
          }
        }
      },
      onReconnecting: (attempt, delay) => {
        if (!active) return;
        setErrorType('disconnected');
        setConnectionStatus(CONNECTION_STATUS.RECONNECTING);
        reportError(`Connection lost. Reconnecting in ${Math.round(delay / 1000)}s (attempt ${attempt})...`);
      },
      onError: () => {
        if (active) {
          hadConnectionError = true;
          setFallbackNotice(null);
          setErrorType('disconnected');
          inFlightRef.current = false;
          resetPendingRef.current = false;
          setPendingReplies(0);
          setIsResetting(false);
          reportConnectionError('WebSocket connection failed');
        }
      },
    });

    clientRef.current = client;
    setConnectionStatus(CONNECTION_STATUS.CONNECTING);
    try {
      client.connect();
    } catch (connectionError) {
      hadConnectionError = true;
      reportConnectionError(errorMessage(connectionError));
    }

    return () => {
      active = false;
      inFlightRef.current = false;
      resetPendingRef.current = false;
      client.disconnect();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [addMessage, reconnectSession, reportConnectionError, reportError, resetSession, setConnectionStatus, startSession]);

  /**
   * @param {string} text
   * @returns {boolean} Whether the message was sent
   */
  const sendMessage = useCallback((text) => {
    if (inFlightRef.current || resetPendingRef.current) return false;

    try {
      if (connectionStatus !== CONNECTION_STATUS.CONNECTED || !sessionId) {
        throw new Error('Chat is not connected');
      }

      const serialized = serializeUserMessage(text);
      const client = clientRef.current;
      if (!client) throw new Error('Chat is not connected');

      inFlightRef.current = true;
      client.send(serialized);
      addMessage({ sender: 'user', text: text.trim(), timestamp: new Date().toISOString() });
      setFallbackNotice(null);
      setErrorType('generic');
      setConnectionStatus(CONNECTION_STATUS.CONNECTED);
      setPendingReplies(1);
      return true;
    } catch (sendError) {
      inFlightRef.current = false;
      reportError(errorMessage(sendError));
      throw sendError;
    }
  }, [addMessage, connectionStatus, reportError, sessionId, setConnectionStatus]);

  const retryConnection = useCallback(() => {
    try {
      if (!clientRef.current) throw new Error('Chat connection is unavailable');
      inFlightRef.current = false; resetPendingRef.current = false;
      setPendingReplies(0);
      setIsResetting(false);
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

  const clarifyPrompt = useCallback(() => setFallbackNotice(null), []);

  const restartChat = useCallback(() => {
    if (inFlightRef.current || resetPendingRef.current) return false;

    try {
      if (connectionStatus !== CONNECTION_STATUS.CONNECTED || !sessionId || !clientRef.current) {
        throw new Error('Chat is not connected');
      }

      resetPendingRef.current = true;
      setIsResetting(true);
      setFallbackNotice(null);
      clientRef.current.send(serializeReset());
      return true;
    } catch (resetError) {
      resetPendingRef.current = false;
      setIsResetting(false);
      reportError(errorMessage(resetError));
      return false;
    }
  }, [connectionStatus, reportError, sessionId]);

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
    isResetting,
    isThinking: pendingReplies > 0,
    canSend: connectionStatus === CONNECTION_STATUS.CONNECTED && sessionId !== null && pendingReplies === 0 && !isResetting,
    canReset: connectionStatus === CONNECTION_STATUS.CONNECTED && sessionId !== null && pendingReplies === 0 && !isResetting,
  };
}
