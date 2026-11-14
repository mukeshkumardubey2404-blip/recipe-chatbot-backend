import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';
import { parseModelReply } from '../src/llm/llmService.js';

const STEPS = [
    { id: 'prep', instruction: 'Chop the tomatoes', question: 'How finely?' },
    { id: 'cook', instruction: 'Simmer the sauce', question: 'How thick is it?' },
];

function connect(url) {
    const socket = new WebSocket(url);
    const inbox = [];
    const waiting = [];
    socket.on('message', (raw) => {
        const message = JSON.parse(raw.toString());
        const waiter = waiting.shift();
        if (waiter) {
            clearTimeout(waiter.timer);
            waiter.resolve(message);
        } else {
            inbox.push(message);
        }
    });
    return {
        socket,
        next() {
            if (inbox.length > 0) return Promise.resolve(inbox.shift());
            return new Promise((resolve, reject) => {
                const waiter = { resolve, timer: null };
                waiter.timer = setTimeout(() => {
                    waiting.splice(waiting.indexOf(waiter), 1);
                    reject(new Error('Timed out waiting for WebSocket event'));
                }, 3000);
                waiting.push(waiter);
            });
        },
        async say(text) {
            socket.send(JSON.stringify({ type: 'user_message', payload: { text } }));
            return this.next();
        },
    };
}

async function withClients(options, count, run) {
    const server = createServer(options);
    await new Promise((resolve) => server.listen(0, resolve));
    const url = `ws://localhost:${server.address().port}/ws`;
    const clients = Array.from({ length: count }, () => connect(url));
    try {
        for (const client of clients) assert.equal((await client.next()).type, 'hello');
        await run(clients);
    } finally {
        for (const client of clients) client.socket.terminate();
        await new Promise((resolve) => server.close(resolve));
    }
}

test('invalid ingredients or steps leave the dish unselected', async () => {
    for (const ingredients of [undefined, [], ['  '], ['tomatoes', 42]]) {
        const parsed = parseModelReply(JSON.stringify({
            intent: 'answer', slots: { dish: 'tomato pasta' }, reply: 'Let us cook.',
            ingredients, steps: STEPS,
        }), ['cuisine'], ['prep', 'cook']);
        assert.equal(parsed.ingredients, null);

        const conversation = new Conversation(['cuisine']);
        conversation.setAnswer('cuisine', 'Italian');
        const turn = await handleTurn(conversation, 'I choose tomato pasta', async () => parsed);
        assert.equal(turn.stage, 'questions');
        assert.equal(turn.recipe, undefined);
        assert.equal(conversation.chosenDish, null);
        assert.match(turn.reply, /try.*recipe again/i);
    }

    const malformedSteps = parseModelReply(JSON.stringify({
        intent: 'answer', slots: { dish: 'tomato pasta' }, reply: 'Let us cook.',
        ingredients: ['200 g pasta'], steps: [{ id: 'prep', instruction: ' ', question: 'Ready?' }],
    }), ['cuisine'], ['prep', 'cook']);
    const conversation = new Conversation(['cuisine']);
    conversation.setAnswer('cuisine', 'Italian');
    const turn = await handleTurn(conversation, 'I choose tomato pasta', async () => malformedSteps);
    assert.equal(turn.stage, 'questions');
    assert.equal(turn.recipe, undefined);
    assert.equal(conversation.chosenDish, null);
});

test('a direct detector cannot select a malformed dish or a dish without ingredients', async () => {
    for (const dish of ['   ', { invalid: true }, 'tomato pasta']) {
        const conversation = new Conversation(['cuisine']);
        conversation.setAnswer('cuisine', 'Italian');
        const turn = await handleTurn(conversation, 'I choose it', async () => ({
            understood: true, intent: 'answer', slots: { dish }, reply: 'Let us cook.', steps: STEPS,
        }));
        assert.equal(turn.stage, 'questions');
        assert.equal(turn.recipe, undefined);
        assert.equal(conversation.chosenDish, null);
    }
});

test('selected recipes reach each WebSocket session with no metadata on normal replies', async () => {
    await withClients({
        questions: ['cuisine'],
        greeting: 'Which cuisine would you like?',
        detectIntent: async (text, state) => state.missing.length > 0
            ? { understood: true, intent: 'answer', slots: { cuisine: text }, reply: 'Cuisine saved.' }
            : state.stage === 'questions'
                ? {
                    understood: true, intent: 'answer', slots: { dish: ` ${state.answers.cuisine} tomato pasta ` },
                    ingredients: [` ${state.answers.cuisine} tomatoes `, ' 200 g pasta '],
                    steps: STEPS, reply: 'Here is your recipe.',
                }
                : { understood: true, intent: 'question', slots: {}, reply: 'Use a little water.' },
    }, 2, async ([first, second]) => {
        assert.equal((await first.next()).payload.recipe, undefined);
        assert.equal((await second.next()).payload.notice, undefined);

        const firstAnswer = await first.say('Italian');
        const secondAnswer = await second.say('Thai');
        assert.equal(firstAnswer.payload.recipe, undefined);
        assert.equal(firstAnswer.payload.notice, undefined);
        assert.equal(secondAnswer.payload.recipe, undefined);

        const firstRecipe = await first.say('I choose it');
        const secondRecipe = await second.say('I choose it');
        assert.deepEqual(firstRecipe.payload.recipe, {
            title: 'Italian tomato pasta',
            ingredients: ['Italian tomatoes', '200 g pasta'],
            steps: ['Chop the tomatoes', 'Simmer the sauce'],
        });
        assert.deepEqual(secondRecipe.payload.recipe, {
            title: 'Thai tomato pasta',
            ingredients: ['Thai tomatoes', '200 g pasta'],
            steps: ['Chop the tomatoes', 'Simmer the sauce'],
        });
        assert.equal(firstRecipe.payload.notice, undefined);
        assert.ok(firstRecipe.payload.timestamp);

        const help = await first.say('Can I substitute water?');
        assert.equal(help.payload.recipe, undefined);
        assert.equal(help.payload.notice, undefined);
    });
});

test('clarification and restart notices follow the existing fallback threshold and reset', async () => {
    await withClients({
        questions: ['cuisine'],
        greeting: 'Which cuisine?',
        fallback: { unknownReply: 'Please clarify.', maxFailures: 2, restartMessage: 'Starting over.' },
        detectIntent: async () => ({ understood: false, intent: 'unknown', slots: {}, reply: 'Please clarify.' }),
    }, 1, async ([client]) => {
        assert.equal((await client.next()).payload.notice, undefined);
        assert.equal((await client.say('unclear')).payload.notice, 'clarification');

        client.socket.send(JSON.stringify({ type: 'reset', payload: {} }));
        assert.equal((await client.next()).type, 'reset_done');
        const greeting = await client.next();
        assert.equal(greeting.payload.text, 'Which cuisine?');
        assert.equal(greeting.payload.notice, undefined);

        assert.equal((await client.say('unclear again')).payload.notice, 'clarification');
        const restart = await client.say('still unclear');
        assert.equal(restart.payload.notice, 'restart');
        assert.equal(restart.payload.text, 'Starting over.');
        assert.equal((await client.say('unclear after restart')).payload.notice, 'clarification');
    });
});

test('missing or failing AI is not mislabeled as a user clarification', async () => {
    for (const options of [
        { questions: ['cuisine'] },
        { questions: ['cuisine'], detectIntent: async () => { throw new Error('test provider failure'); } },
    ]) {
        await withClients(options, 1, async ([client]) => {
            const reply = await client.say('Italian');
            assert.equal(reply.type, 'bot_message');
            assert.equal(reply.payload.notice, undefined);
            assert.equal(reply.payload.recipe, undefined);
        });
    }
});
