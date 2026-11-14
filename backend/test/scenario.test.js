import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createServer } from '../src/app.js';
import { loadConfig } from '../src/config/loadConfig.js';

const config = loadConfig();

// A cooking step for every step id in the config, each with a real question.
const STEPS = config.cookingSteps.map((id) => ({
    id,
    instruction: `Do the ${id} step`,
    question: `How did the ${id} step go?`,
}));

// Fake AI shaped like the real one. It remembers which prompt (question name,
// dish choice, cooking step id or closing) each turn was about.
function makeFakeAI() {
    const prompts = [];
    async function detectIntent(userText, state) {
        if (state.stage === 'questions' && state.missing.length > 0) {
            prompts.push(state.missing[0]);
            const next = state.missing[1];
            const reply = next ? config.questionText[next] : 'How about pasta alla norma? Shall we cook it?';
            return { understood: true, intent: 'answer', slots: { [state.missing[0]]: userText }, reply };
        }
        if (state.stage === 'questions') {
            prompts.push('dish');
            return { understood: true, intent: 'answer', slots: { dish: 'pasta alla norma' }, ingredients: ['200 g pasta', '1 aubergine'], steps: STEPS, reply: STEPS[0].question };
        }
        if (state.stage === 'cooking') {
            prompts.push(state.step.id);
            const index = STEPS.findIndex((s) => s.id === state.step.id);
            const next = STEPS[index + 1];
            const reply = next ? next.question : 'Would you like a dessert or another recipe?';
            return { understood: true, intent: 'next_step', slots: {}, reply };
        }
        prompts.push(state.stage);
        return { understood: true, intent: 'answer', slots: {}, reply: 'Enjoy your meal, see you next time!' };
    }
    return { detectIntent, prompts };
}

// Waits until `count` messages have arrived and returns them as a list.
function waitFor(socket, count) {
    return new Promise((resolve) => {
        const list = [];
        const onMessage = (data) => {
            list.push(JSON.parse(data.toString()));
            if (list.length === count) {
                socket.off('message', onMessage);
                resolve(list);
            }
        };
        socket.on('message', onMessage);
    });
}

test('a full recipe conversation: preferences, dish choice, cooking and closing', async () => {
    const ai = makeFakeAI();
    const closingPrompt = config.questionText[config.closingQuestion];
    const server = createServer({ questions: config.questions, greeting: config.greeting, detectIntent: ai.detectIntent, closingPrompt, limits: {maxMessages:1000} });
    await new Promise((resolve) => server.listen(0, resolve));
    const socket = new WebSocket(`ws://localhost:${server.address().port}/ws`);

    const [, greeting] = await waitFor(socket, 2);
    const botPrompts = [greeting.payload.text];

    // 22 questions + 1 dish choice + 10 cooking steps + 1 closing answer
    const turns = config.questions.length + 1 + STEPS.length + 1;
    for (let i = 1; i <= turns; i++) {
        const answer = waitFor(socket, 1);
        const cookingStart = config.questions.length + 1;
        const text = i <= config.questions.length ? `answer ${i}`
            : i === cookingStart ? 'pasta alla norma please'
                : i <= cookingStart + STEPS.length ? `I finished step ${i - cookingStart}`
                    : 'a dessert please';
        socket.send(JSON.stringify({ type: 'user_message', payload: { text } }));
        const [reply] = await answer;
        assert.equal(reply.type, 'bot_message');
        botPrompts.push(reply.payload.text);
        if (i === cookingStart + STEPS.length) {
            assert.equal(reply.payload.text, `Recipe complete! ${closingPrompt}`);
        }
    }

    // at least 21 meaningful turns
    assert.ok(turns >= 21);
    assert.equal(ai.prompts.length, turns);

    // every turn was about a different prompt: no question was asked twice
    assert.equal(new Set(ai.prompts).size, ai.prompts.length);

    // all three phases were reached, in order, and then the closing
    assert.equal(ai.prompts[0], 'cuisine');
    assert.equal(ai.prompts[config.questions.length], 'dish');
    assert.equal(ai.prompts[config.questions.length + 1], STEPS[0].id);
    assert.equal(ai.prompts[ai.prompts.length - 1], 'closing');

    // the bot never repeated itself and never sent filler like "next?"
    assert.equal(new Set(botPrompts).size, botPrompts.length);
    for (const text of botPrompts) {
        assert.doesNotMatch(text, /^(next|ready|ok)\??$/i);
    }

    socket.terminate();
    await new Promise((resolve) => server.close(resolve));
});
