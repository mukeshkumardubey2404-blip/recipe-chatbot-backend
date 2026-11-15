import { WebSocketServer } from 'ws';
import { parseClientEvent } from './protocol/validate.js';
import { Conversation } from './engine/conversation.js';
import { handleTurn } from './engine/dialogue.js';
import { isAllowedOrigin, createRateLimiter } from './limits.js';

// at most 100 open chats, and 20 messages per minute per chat
const DEFAULT_LIMITS = { maxSessions: 100, maxMessages: 20, windowMs: 60000 };

function send(socket, type, payload) {
    socket.send(JSON.stringify({ type, payload, timestamp: new Date().toISOString() }));
}

async function aiNotConnected() {
    return { understood: false, slots: {}, reply: 'The AI is not connected yet.', aiError: true };
}

const DEFAULT_FALLBACK = {
    unknownReply: "Sorry, I didn't get that. Could you rephrase it?",
    maxFailures: 3,
    maxNoProgress: 5,
    restartMessage: "Let's start over.",
};

export function attachWebSocket(httpServer, sessions, options = {}) {
    const questions = options.questions || [];
    const detectIntent = options.detectIntent || aiNotConnected;
    const fallback = { ...DEFAULT_FALLBACK, ...(options.fallback || {}) };
    const greeting = options.greeting;
    const closingPrompt = options.closingPrompt;
    const limits = { ...DEFAULT_LIMITS, ...(options.limits || {}) };

    // a chat message is at most 500 characters, so 16 KB is plenty
    const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 16 * 1024 });

    wss.on('connection', (socket, req) => {
        // without this listener a broken or oversized frame would crash the whole server
        socket.on('error', (err) => console.error('socket error:', err.message));

        // block browsers from other websites
        if (!isAllowedOrigin(req.headers.origin, req.headers.host)) {
            socket.close(1008, 'origin not allowed');
            return;
        }
        // too many chats open at once (wss.clients already counts this one)
        if (wss.clients.size > limits.maxSessions) {
            socket.close(1013, 'server busy');
            return;
        }
        const allowMessage = createRateLimiter(limits.maxMessages, limits.windowMs);

        const sessionId = sessions.create();
        const conversation = new Conversation(questions);
        let failures = 0;
        let noProgress = 0;
        const seenIds = new Set();   // message ids we already handled
        let busy = false;            // true while we wait for the AI

        const detectWithHistory = (text, state) =>
            detectIntent(text, { ...state, history: sessions.getMessages(sessionId).slice(0, -1) });

        function sendGreeting() {
            if (!greeting) return;
            const botMessage = sessions.addMessage(sessionId, 'bot', greeting);
            send(socket, 'bot_message', botMessage);
        }

        send(socket, 'hello', { sessionId });
        sendGreeting();

        socket.on('message', async (raw) => {
            if (!allowMessage()) {
                send(socket, 'error', { code: 'rate_limited' });
                return;
            }

            const result = parseClientEvent(raw.toString());

            if (!result.ok) {
                send(socket, 'error', { code: result.error });
                return;
            }

            if (result.event.type === 'user_message') {
                const { text, id } = result.event.payload;
                const clientSession = result.event.payload.sessionId;

                if (clientSession !== undefined && clientSession !== sessionId) {
                    send(socket, 'error', { code: 'session_mismatch' });
                    return;
                }

                if (busy) {
                    send(socket, 'error', { code: 'busy' });
                    return;
                }

                if (id !== undefined) {
                    if (seenIds.has(id)) {
                        send(socket, 'error', { code: 'duplicate_id' });
                        return;
                    }
                    seenIds.add(id);
                }

                sessions.addMessage(sessionId, 'user', text);

                busy = true;
                let turn;
                try {
                    turn = await handleTurn(conversation, text, detectWithHistory, closingPrompt);
                } catch (err) {
                    console.error('detectIntent failed:', err.message);
                    turn = { reply: fallback.unknownReply, understood: false, complete: false, aiError: true };
                }
                busy = false;

                if (socket.readyState !== socket.OPEN) return; // page was closed while the AI was answering

                failures = turn.understood ? 0 : failures + 1;
                const stuck = !turn.understood || (turn.stage === 'questions' && !turn.complete && !turn.progressed);
                noProgress = stuck ? noProgress + 1 : 0;

                if (failures >= fallback.maxFailures || noProgress >= fallback.maxNoProgress) {
                    //too many failed or stuck turns, start over
                    failures = 0;
                    noProgress = 0;
                    conversation.reset();
                    sessions.reset(sessionId);
                    const restart = sessions.addMessage(sessionId, 'bot', fallback.restartMessage, { notice: 'restart' });
                    send(socket, 'bot_message', restart);
                    return;
                }

                const metadata = turn.recipe
                    ? { recipe: turn.recipe }
                    : !turn.understood && !turn.aiError ? { notice: 'clarification' } : {};
                const reply = sessions.addMessage(sessionId, 'bot', turn.reply || fallback.unknownReply, metadata);
                send(socket, 'bot_message', reply);
            }

            if (result.event.type === 'reset') {
                sessions.reset(sessionId);
                conversation.reset();
                failures = 0;
                noProgress = 0;
                send(socket, 'reset_done', {});
                sendGreeting();
            }
        });

        socket.on('close', () => {
            sessions.delete(sessionId);
        });
    });
}