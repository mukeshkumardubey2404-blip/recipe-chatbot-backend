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

const DEFAULT_FALLBACK = {
    unknownReply: "Sorry, I didn't get that. Could you rephrase it?",
    maxFailures: 3,
    restartMessage: "Let's start over.",
};

export function attachWebSocket(httpServer, sessions, options = {}) {
    const questions = options.questions || [];
    const detectIntent = options.detectIntent || aiNotConnected;
    const fallback = { ...DEFAULT_FALLBACK, ...(options.fallback || {}) };

    const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    wss.on('connection', (socket) => {
        const sessionId = sessions.create();
        const conversation = new Conversation(questions);
        let failures = 0; // CHAT-12: consecutive turns the bot failed (error or not understood)

        // Gives the AI the earlier messages of this session (without the one being answered now).
        const detectWithHistory = (text, state) =>
            detectIntent(text, { ...state, history: sessions.getMessages(sessionId).slice(0, -1) });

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

                let turn;
                try {
                    turn = await handleTurn(conversation, text, detectWithHistory);
                } catch (err) {
                    console.error(`[ws] detectIntent failed for session ${sessionId}:`, err.message);
                    turn = { reply: fallback.unknownReply, understood: false, complete: false };
                }

                failures = turn.understood ? 0 : failures + 1;

                if (failures >= fallback.maxFailures) {
                    // Too many failed turns in a row: restart the chat.
                    failures = 0;
                    conversation.reset();
                    sessions.reset(sessionId);
                    const restart = sessions.addMessage(sessionId, 'bot', fallback.restartMessage);
                    send(socket, 'bot_message', restart);
                    return;
                }

                const reply = sessions.addMessage(sessionId, 'bot', turn.reply || fallback.unknownReply);
                send(socket, 'bot_message', reply);
            }

            if (result.event.type === 'reset') {
                sessions.reset(sessionId);
                conversation.reset();
                failures = 0;
                send(socket, 'reset_done', {});
            }
        });

        socket.on('close', () => {
            sessions.delete(sessionId);
        });
    });
}