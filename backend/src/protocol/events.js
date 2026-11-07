//Message types shared by browser and server. See docs/protocol.md.
export const CLIENT_EVENTS = Object.freeze({
    USER_MESSAGE: 'user_message',
    RESET:'reset',
 });

export const SERVER_EVENTS = Object.freeze({
    HELLO: 'hello',
    BOT_MESSAGE: 'bot_message',
    RESET_DONE: 'reset_done',
    ERROR: 'error',
});

export const MAX_TEXT_LENGTH = 500;

