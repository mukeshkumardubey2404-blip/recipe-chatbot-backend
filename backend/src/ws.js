import { WebSocketServer } from 'ws';
import { parseClientEvent } from './protocol/validate.js';
import { Conversation } from './engine/conversation.js';
import { handleTurn } from './engine/dialogue.js';

function send(socket, type, payload) {
    socket.send(JSON.stringify({ type, payload, timestamp: new Date().toISOString() }));
}

async function aiNotConnected() {
    return { understood: false, slots: {}, reply: 'The AI is not connected yet.' };
}

export function attachWebSocket(httpServer, sessions, options = {}) {
    const questions = options.questions || [];
    const detectIntent = options.detectIntent || aiNotConnected;

    const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    wss.on('connection', (socket) => {
        const sessionId = sessions.create();
        const conversation = new Conversation(questions);

        send(socket, 'hello', { sessionId });

        socket.on('message', async (raw) => {
            const result = parseClientEvent(raw.toString());

            if (!result.ok) {
                send(socket, 'error', { code: result.error });
                return;
            }

            if (result.event.type === 'user_message') {
                const text = result.event.payload.text;
                sessions.addMessage(sessionId, 'user', text);

                const turn = await handleTurn(conversation, text, detectIntent);
                const reply = sessions.addMessage(sessionId, 'bot', turn.reply);

                send(socket, 'bot_message', reply);
            }

            if (result.event.type === 'reset') {
                sessions.reset(sessionId);
                conversation.reset();
                send(socket, 'reset_done', {});
            }
        });

        socket.on('close', () => {
            sessions.delete(sessionId);
        });
    });
}