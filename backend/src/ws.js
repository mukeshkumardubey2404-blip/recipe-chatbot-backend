import { WebSocketServer } from 'ws';
import { parseClientEvent } from './protocol/validate.js';

function send(socket, type, payload) {
    socket.send(JSON.stringify({ type, payload, timestamp: new Date().toISOString() }));
}

export function attachWebSocket(httpServer, sessions) {
    const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    wss.on('connection', (socket) => {
        const sessionId = sessions.create();
        send(socket, 'hello', { sessionId });

        socket.on('message', (raw) => {
            const result = parseClientEvent(raw.toString());

            if (!result.ok) {
                send(socket, 'error', { code: result.error });
                return;
            }

            if (result.event.type === 'user_message') {
                const text = result.event.payload.text;
                sessions.addMessage(sessionId, 'user', text);
                const botReply = sessions.addMessage(sessionId, 'bot', `You said: ${text}`);
                send(socket, 'bot_message', botReply);
            }

            if (result.event.type === 'reset') {
                sessions.reset(sessionId);
                send(socket, 'reset_done', {});
            }
        });

        socket.on('close', () => {
            sessions.delete(sessionId);
        });
    });
}