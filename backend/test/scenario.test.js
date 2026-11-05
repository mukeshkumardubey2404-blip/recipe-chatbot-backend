import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';

const QUESTIONS = ['cuisine', 'diet', 'meal_type', 'servings', 'cooking_time',
    'skill_level', 'allergies', 'spice_level', 'equipment', 'ingredients'];

// Fake AI: saves the user's text as the answer to the first open question.
// When nothing is open any more, it answers follow-up questions.
async function fakeDetectIntent(userText, state) {
    if (state.missing.length === 0) {
        return { understood: true, slots: {}, reply: 'follow-up: ' + userText };
    }

    const slots = {};
    slots[state.missing[0]] = userText;

    return { understood: true, slots, reply: 'saved ' + state.missing[0] };
}

let server;
let url;

before(async () => {
    server = createServer({ questions: QUESTIONS, detectIntent: fakeDetectIntent });
    await new Promise((resolve) => server.listen(0, resolve));
    url = `ws://localhost:${server.address().port}/ws`;
});

after(() => new Promise((resolve) => server.close(resolve)));

function nextMessage(socket) {
    return new Promise((resolve) => {
        socket.once('message', (data) => resolve(JSON.parse(data.toString())));
    });
}

async function say(socket, text) {
    socket.send(JSON.stringify({ type: 'user_message', payload: { text } }));
    return nextMessage(socket);
}

test('a full recipe conversation with more than 20 turns', async () => {
    const socket = new WebSocket(url);
    await nextMessage(socket);

    // Turns 1-10: answer every question in order
    for (const name of QUESTIONS) {
        const reply = await say(socket, 'answer for ' + name);
        assert.equal(reply.type, 'bot_message');
        assert.equal(reply.payload.text, 'saved ' + name);
    }

    // Turns 11-22: follow-up questions after everything is answered
    for (let turn = 11; turn <= 22; turn++) {
        const reply = await say(socket, 'question ' + turn);
        assert.equal(reply.payload.text, 'follow-up: question ' + turn);
    }

    socket.terminate();
});