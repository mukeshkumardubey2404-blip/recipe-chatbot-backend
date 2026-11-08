import { MAX_TEXT_LENGTH } from "./events.js";

export function parseClientEvent(raw) {
    let data;
    try {
        data = JSON.parse(raw);
    } catch(err) {
        return { ok: false, error: 'bad_json' };
    }
    if (!data) {
        return { ok: false, error: 'bad_json' };
    }
    if (data.type === 'reset') {
        return { ok: true, event: data };
    }

    if (data.type !== 'user_message') {
        return { ok: false, error: 'unknown_type' };
    }

    const text = data.payload && data.payload.text;
    if (typeof text !== 'string' || text.trim() === '') {
        return { ok: false, error: 'empty_text' };
    }
    if (text.length > MAX_TEXT_LENGTH) {
        return { ok: false, error: 'too_long' };
    }

    const id = data.payload.id;
    const sessionId = data.payload.sessionId;

    if (id !== undefined && typeof id !== 'string') {
        return { ok: false, error: 'bad_id' };
    }

    const event = { type: 'user_message', payload: { text: text.trim() } };

    if (id !== undefined) {
        event.payload.id = id;
    }
    if (sessionId !== undefined) {
        event.payload.sessionId = sessionId;
    }

    return { ok: true, event };
}