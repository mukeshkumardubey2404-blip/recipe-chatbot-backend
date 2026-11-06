import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';

const STEPS = [];
for (let i = 1; i <= 10; i++) {
    STEPS.push({ id: 'step' + i, instruction: 'Do step ' + i, question: 'Question ' + i + '?' });
}

// Fake AI shaped like Victoria's llmService: one answer per turn,
// then slots.dish + result.steps, then plain answers during cooking.
// It remembers every state it gets, so the tests can check what handleTurn sends.
function makeFakeAI() {
    const seen = [];
    async function detectIntent(userText, state) {
        seen.push(state);
        if (state.missing.length > 0) {
            const slots = {};
            slots[state.missing[0]] = userText;
            return { understood: true, intent: 'answer', slots, reply: 'ok' };
        }
        if (state.stage === 'questions') {
            return { understood: true, intent: 'answer', slots: { dish: 'pad thai' }, steps: STEPS, reply: 'Pad Thai it is!' };
        }
        if (userText.endsWith('?')) {
            return { understood: true, intent: 'question', slots: {}, reply: 'Good question!' };
        }
        return { understood: true, intent: 'answer', slots: {}, reply: 'ok' };
    }
    return { detectIntent, seen };
}

async function startCooking(c, ai) {
    await handleTurn(c, 'thai', ai.detectIntent);
    return handleTurn(c, 'pad thai please', ai.detectIntent);
}

test('choosing a dish passes the dish and steps to the stage tracker', async () => {
    const c = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    const turn = await startCooking(c, ai);

    assert.equal(turn.stage, 'cooking');
    assert.equal(turn.progressed, true);
    assert.equal(c.chosenDish, 'pad thai');
    assert.equal(c.steps.length, 10);
    assert.equal(c.currentStep().id, 'step1');
});

test('during cooking the AI gets the current step, then the closing stage', async () => {
    const c = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    await startCooking(c, ai);

    for (let i = 1; i <= 10; i++) {
        await handleTurn(c, 'answer ' + i, ai.detectIntent);
        const state = ai.seen[ai.seen.length - 1];
        assert.equal(state.stage, 'cooking');
        assert.equal(state.step.id, 'step' + i);
    }
    assert.equal(c.stage, 'closing');

    const last = await handleTurn(c, 'a dessert please', ai.detectIntent);
    assert.equal(ai.seen[ai.seen.length - 1].stage, 'closing');
    assert.equal(last.stage, 'done');
});

test('a question during cooking does not skip a step', async () => {
    const c = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    await startCooking(c, ai);

    const turn = await handleTurn(c, 'can I use butter?', ai.detectIntent);
    assert.equal(turn.progressed, false);
    assert.equal(c.currentStep().id, 'step1');
});

test('a not understood answer does not skip a step', async () => {
    const c = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    await startCooking(c, ai);

    const confused = async () => ({ understood: false, slots: {}, reply: 'Sorry?' });
    await handleTurn(c, 'blabla', confused);
    assert.equal(c.currentStep().id, 'step1');
});