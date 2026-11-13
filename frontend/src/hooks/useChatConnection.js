// @ts-check

import { useCallback, useEffect, useRef, useState } from 'react';
import useChatSession, { CONNECTION_STATUS } from './useChatSession.js';
import { createSocketClient } from '../services/socketClient.js';
import { parseServerMessage, serializeReset, serializeUserMessage } from '../services/chatSessionAdapter.js';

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
  const inFlightRef = useRef(false);
  const resetPendingRef = useRef(false);
  const [pendingReplies, setPendingReplies] = useState(0);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    let active = true;
    let hadConnectionError = false;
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
              inFlightRef.current = false;
              resetPendingRef.current = false;
              setPendingReplies(0);
              setIsResetting(false);
              startSession(event.sessionId);
              break;
            case 'bot_message':
              if (resetPendingRef.current) break;
              inFlightRef.current = false;
              setPendingReplies(0);
              addMessage(event.message);
              break;
            case 'reset_done':
              inFlightRef.current = false;
              resetPendingRef.current = false;
              setPendingReplies(0);
              setIsResetting(false);
              resetSession();
              break;
            case 'error':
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
          inFlightRef.current = false;
          resetPendingRef.current = false;
          setPendingReplies(0);
          setIsResetting(false);
          setConnectionStatus(CONNECTION_STATUS.DISCONNECTED);
          if (!hadConnectionError) {
            reportError('Chat connection closed. Refresh the page to reconnect.');
          }
        }
      },
      onError: () => {
        if (active) {
          hadConnectionError = true;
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
  }, [addMessage, reportConnectionError, reportError, resetSession, setConnectionStatus, startSession]);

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
      setPendingReplies(1);
      return true;
    } catch (sendError) {
      inFlightRef.current = false;
      reportError(errorMessage(sendError));
      throw sendError;
    }
  }, [addMessage, connectionStatus, reportError, sessionId]);

  const restartChat = useCallback(() => {
    if (inFlightRef.current || resetPendingRef.current) return false;

    try {
      if (connectionStatus !== CONNECTION_STATUS.CONNECTED || !sessionId || !clientRef.current) {
        throw new Error('Chat is not connected');
      }

      resetPendingRef.current = true;
      setIsResetting(true);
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
    sendMessage,
    restartChat,
    isResetting,
    isThinking: pendingReplies > 0,
    canSend: connectionStatus === CONNECTION_STATUS.CONNECTED && sessionId !== null && pendingReplies === 0 && !isResetting,
    canReset: connectionStatus === CONNECTION_STATUS.CONNECTED && sessionId !== null && pendingReplies === 0 && !isResetting,
  };
}
