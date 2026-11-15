import { createServer } from '../../../backend/src/app.js';
import { createSocketClient } from '../../src/services/socketClient.js';
import { parseServerMessage, serializeUserMessage } from '../../src/services/chatSessionAdapter.js';
import { CHAT_SESSION_ACTION, chatSessionReducer, createInitialChatSessionState } from '../../src/hooks/useChatSession.js';

export const GREETING = 'Hi, I am Chef Luigi!';
const QUESTIONS = ['cuisine', 'diet'];
const STEPS = ['prep', 'cook', 'plate'];

// scripted AI so the flow is the same on every run
async function detectIntent(userText, state) {
  if (state.stage === 'questions' && state.missing.length > 0) {
    return { understood: true, intent: 'answer', slots: { [state.missing[0]]: userText }, reply: `Noted ${userText}.` };
  }
  if (state.stage === 'questions') {
    const steps = STEPS.map((id) => ({ id, instruction: `Do the ${id}.`, question: `How did the ${id} go?` }));
    return { understood: true, intent: 'answer', slots: { dish: 'Lentil curry' }, ingredients: ['200 g lentils', '1 onion'], steps, reply: 'Lentil curry it is!' };
  }
  if (state.stage === 'cooking') return { understood: true, intent: 'next_step', slots: {}, reply: 'Nice.' };
  return { understood: true, intent: 'answer', slots: {}, reply: 'Enjoy!' };
}

// the real backend on a free port, with the scripted AI
export async function startServer() {
  const server = createServer({ questions: QUESTIONS, greeting: GREETING, closingPrompt: 'Dessert?', detectIntent });
  const sockets = new Set();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  return {
    url: `ws://localhost:${server.address().port}/ws`,
    dropConnections: () => sockets.forEach((socket) => socket.destroy()),
    stop: () => new Promise((resolve) => {
      sockets.forEach((socket) => socket.destroy());
      server.close(resolve);
    }),
  };
}

// the frontend modules wired together the way the chat hook uses them
export function openChat(url) {
  let state = createInitialChatSessionState();
  const dispatch = (action) => { state = chatSessionReducer(state, action); };
  const listeners = new Set();
  const notify = () => listeners.forEach((check) => check());

  const client = createSocketClient({
    url,
    retryDelays: [50, 100, 200],
    onMessage: ({ data }) => {
      const event = parseServerMessage(data);
      if (event.type === 'hello') {
        const reconnect = state.sessionId && state.sessionId !== event.sessionId;
        dispatch({ type: reconnect ? CHAT_SESSION_ACTION.SESSION_RECONNECTED : CHAT_SESSION_ACTION.SESSION_STARTED, payload: event.sessionId });
      }
      if (event.type === 'bot_message') dispatch({ type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: event.message });
      if (event.type === 'reset_done') dispatch({ type: CHAT_SESSION_ACTION.SESSION_RESET });
      if (event.type === 'error') dispatch({ type: CHAT_SESSION_ACTION.ERROR_REPORTED, payload: event.message });
      notify();
    },
  });

  const waitFor = (check, label) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${label}`)), 3000);
    const run = () => {
      if (!check(state)) return;
      clearTimeout(timer);
      listeners.delete(run);
      resolve(state);
    };
    listeners.add(run);
    run();
  });

  const lastBot = () => [...state.messages].reverse().find((m) => m.sender === 'bot');

  async function send(text) {
    const count = state.messages.length;
    dispatch({ type: CHAT_SESSION_ACTION.MESSAGE_ADDED, payload: { sender: 'user', text, timestamp: new Date().toISOString() } });
    client.send(serializeUserMessage(text));
    await waitFor((s) => s.messages.length > count + 1, `a reply to "${text}"`);
    return lastBot().text;
  }

  client.connect();
  return { client, send, waitFor, lastBot, get state() { return state; } };
}
