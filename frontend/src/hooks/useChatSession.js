// @ts-check

import { useCallback, useReducer } from 'react';

export const CONNECTION_STATUS = Object.freeze({
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  RECONNECTING: 'reconnecting',
  ERROR: 'error',
});

export const CHAT_SESSION_ACTION = Object.freeze({
  CONNECTION_STATUS_CHANGED: 'connection_status_changed',
  SESSION_STARTED: 'session_started',
  SESSION_RECONNECTED: 'session_reconnected',
  MESSAGE_ADDED: 'message_added',
  SESSION_RESET: 'session_reset',
  ERROR_REPORTED: 'error_reported',
  CONNECTION_ERROR_REPORTED: 'connection_error_reported',
});

/**
 * @typedef {'user' | 'bot'} MessageSender
 * @typedef {'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'} ConnectionStatus
 * @typedef {{ title: string, ingredients: string[], steps: string[], prepTime?: string, cookTime?: string }} RecipeData
 *
 * @typedef {object} ChatMessage
 * @property {string} [id]
 * @property {MessageSender} sender
 * @property {string} text
 * @property {string} timestamp ISO 8601 timestamp
 * @property {RecipeData} [recipe]
 * @property {'clarification' | 'restart'} [notice]
 *
 * @typedef {object} ChatSessionState
 * @property {ChatMessage[]} messages
 * @property {ConnectionStatus} connectionStatus
 * @property {string | null} sessionId
 * @property {string | null} error
 */

/**
 * @typedef {
 *   | {
 *       type: 'connection_status_changed',
 *       payload: ConnectionStatus
 *     }
 *   | {
 *       type: 'session_started',
 *       payload: string
 *     }
 *   | {
 *       type: 'session_reconnected',
 *       payload: string
 *     }
 *   | {
 *       type: 'message_added',
 *       payload: ChatMessage
 *     }
 *   | {
 *       type: 'session_reset'
 *     }
 *   | {
 *       type: 'error_reported',
 *       payload: string
 *     }
 *   | {
 *       type: 'connection_error_reported',
 *       payload: string
 *     }
 * } ChatSessionAction
 */

/** @returns {ChatSessionState} */
export function createInitialChatSessionState() {
  return {
    messages: [],
    connectionStatus: CONNECTION_STATUS.DISCONNECTED,
    sessionId: null,
    error: null,
  };
}

/**
 * Pure state transition function, exported so state behavior can be tested
 * without opening a WebSocket connection.
 *
 * @param {ChatSessionState} state
 * @param {ChatSessionAction} action
 * @returns {ChatSessionState}
 */
export function chatSessionReducer(state, action) {
  switch (action.type) {
    case CHAT_SESSION_ACTION.CONNECTION_STATUS_CHANGED:
      return {
        ...state,
        connectionStatus: action.payload,
        error: action.payload === CONNECTION_STATUS.CONNECTING || action.payload === CONNECTION_STATUS.CONNECTED
          ? null
          : state.error,
      };

    case CHAT_SESSION_ACTION.SESSION_STARTED:
      return {
        ...state,
        sessionId: action.payload,
        messages: state.sessionId === action.payload ? state.messages : [],
        connectionStatus: CONNECTION_STATUS.CONNECTED,
        error: null,
      };

    case CHAT_SESSION_ACTION.SESSION_RECONNECTED:
      // the server starts a new conversation, but the old messages stay visible
      return {
        ...state,
        sessionId: action.payload,
        connectionStatus: CONNECTION_STATUS.CONNECTED,
        error: null,
      };

    case CHAT_SESSION_ACTION.MESSAGE_ADDED:
      if (action.payload.id && state.messages.some((message) => message.id === action.payload.id)) {
        return state;
      }
      return {
        ...state,
        messages: [...state.messages, action.payload],
      };

    case CHAT_SESSION_ACTION.SESSION_RESET:
      return {
        ...state,
        messages: [],
        error: null,
      };

    case CHAT_SESSION_ACTION.ERROR_REPORTED:
      return {
        ...state,
        error: action.payload,
      };

    case CHAT_SESSION_ACTION.CONNECTION_ERROR_REPORTED:
      return {
        ...state,
        connectionStatus: CONNECTION_STATUS.ERROR,
        error: action.payload,
      };

    default:
      return state;
  }
}

export default function useChatSession() {
  const [state, dispatch] = useReducer(
    chatSessionReducer,
    undefined,
    createInitialChatSessionState,
  );

  /** @param {ConnectionStatus} status */
  const setConnectionStatus = useCallback((status) => {
    dispatch({
      type: CHAT_SESSION_ACTION.CONNECTION_STATUS_CHANGED,
      payload: status,
    });
  }, []);

  /** @param {string} sessionId */
  const startSession = useCallback((sessionId) => {
    dispatch({
      type: CHAT_SESSION_ACTION.SESSION_STARTED,
      payload: sessionId,
    });
  }, []);

  /** @param {string} sessionId */
  const reconnectSession = useCallback((sessionId) => {
    dispatch({
      type: CHAT_SESSION_ACTION.SESSION_RECONNECTED,
      payload: sessionId,
    });
  }, []);

  /** @param {ChatMessage} message */
  const addMessage = useCallback((message) => {
    dispatch({
      type: CHAT_SESSION_ACTION.MESSAGE_ADDED,
      payload: message,
    });
  }, []);

  const resetSession = useCallback(() => {
    dispatch({ type: CHAT_SESSION_ACTION.SESSION_RESET });
  }, []);

  /** @param {string} message */
  const reportError = useCallback((message) => {
    dispatch({
      type: CHAT_SESSION_ACTION.ERROR_REPORTED,
      payload: message,
    });
  }, []);

  /** @param {string} message */
  const reportConnectionError = useCallback((message) => {
    dispatch({
      type: CHAT_SESSION_ACTION.CONNECTION_ERROR_REPORTED,
      payload: message,
    });
  }, []);

  return {
    ...state,
    setConnectionStatus,
    startSession,
    reconnectSession,
    addMessage,
    resetSession,
    reportError,
    reportConnectionError,
  };
}
