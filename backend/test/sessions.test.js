import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';
import { loadConfig } from '../src/config/loadConfig.js';

const config = loadConfig();
const QUESTIONS = ['cuisine', 'diet'];
const GREETING = 'Hi, I am Chef Luigi!';

// Fake AI: the dish and every step question contain the cuisine,
// so we can see which session a reply belongs to.
function makeFakeAI() {
    const calls = [];
    async function detectIntent(userText, state) {
        calls.push(state);
        if (state.stage === 'questions' && state.missing.length > 0) {
            return { understood: true, intent: 'answer', slots: { [state.missing[0]]: userText }, reply: `saved ${state.missing[0]}` };
        }
        if (state.stage === 'questions') {
            const dish = `${state.answers.cuisine} noodles`;
            const steps = config.cookingSteps.map((id) => ({ id, instruction: `do ${id}`, question: `${dish}: how did ${id} go?` }));
            return { understood: true, intent: 'answer', slots: { dish }, ingredients: ['200 g noodles'], steps, reply: steps[0].question };
        }
        if (state.stage === 'cooking') {
            return { understood: true, intent: 'next_step', slots: {}, reply: `${state.answers.cuisine}: ${state.step.id} done` };
        }
        return { understood: true, intent: 'answer', slots: {}, reply: 'Enjoy your meal!' };
    }
    return { detectIntent, calls };
}

// Collects every message of one client, so nothing is lost.
function connect(url) {
    const socket = new WebSocket(url);
    const inbox = [];
    const waiting = [];
    socket.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (waiting.length > 0) {
            waiting.shift()(msg);
        } else {
            inbox.push(msg);
        }
    });
    const next = () => (inbox.length > 0 ? Promise.resolve(inbox.shift()) : new Promise((resolve) => waiting.push(resolve)));
    const say = async (text) => {
        socket.send(JSON.stringify({ type: 'user_message', payload: { text } }));
        return next();
    };
    return { socket, next, say };
}

test('two sessions cook different dishes, a reset only restarts one of them', async () => {
    const ai = makeFakeAI();
    const server = createServer({ questions: QUESTIONS, greeting: GREETING, detectIntent: ai.detectIntent });
    await new Promise((resolve) => server.listen(0, resolve));
    const url = `ws://localhost:${server.address().port}/ws`;

    const a = connect(url);
    const b = connect(url);
    await a.next(); await a.next(); // hello + greeting
    await b.next(); await b.next();

    // both sessions answer the questions and pick a dish
    await a.say('italian'); await a.say('vegan');
    await b.say('thai'); await b.say('none');
    assert.ok((await a.say('let us cook')).payload.text.startsWith('italian noodles: how did ingredients_check go?'));
    assert.ok((await b.say('let us cook')).payload.text.startsWith('thai noodles: how did ingredients_check go?'));
    // cooking progress is separate: A does 3 steps, B does 1
    await a.say('done'); await a.say('done');
    assert.ok((await a.say('done')).payload.text.startsWith('italian: prep done'));
    assert.ok((await b.say('done')).payload.text.startsWith('thai: ingredients_check done'));

    // the AI never saw the other session's messages in the history
    for (const state of ai.calls) {
        const texts = state.history.map((m) => m.text).join(' ');
        assert.ok(!(texts.includes('italian') && texts.includes('thai')), 'history mixed two sessions');
    }

    // reset A: greeting again and back to the first question
    a.socket.send(JSON.stringify({ type: 'reset', payload: {} }));
    const resetDone = await a.next();
    assert.equal(resetDone.type, 'reset_done');
    assert.equal((await a.next()).payload.text, GREETING);
    assert.equal((await a.say('mexican')).payload.text, 'saved cuisine');

    // B was not touched by A's reset: it continues with its 2nd step
    const bReply = await b.say('done');
    assert.ok(bReply.payload.text.startsWith('thai: equipment_check done'));
    assert.equal(bReply.payload.sender, 'bot');
    assert.ok(bReply.payload.timestamp >= resetDone.timestamp);

    a.socket.terminate();
    b.socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});
