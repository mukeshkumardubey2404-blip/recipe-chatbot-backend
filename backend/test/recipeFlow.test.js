import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';

const STEPS = [];
for (let i = 1; i <= 10; i++) {
    STEPS.push({ id: 'step' + i, instruction: 'Do step ' + i, question: 'Question ' + i + '?' });
}

// Fake AI shaped like llmService: one preference per turn,
// then slots.dish + result.steps, then explicit cooking progress.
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
            return { understood: true, intent: 'answer', slots: { dish: 'pad thai' }, ingredients: ['200 g rice noodles'], steps: STEPS, reply: 'Pad Thai it is!' };
        }
        if (userText.includes('different recipe')) {
            return { understood: true, intent: 'change_dish', slots: {}, reply: 'How about curry instead?' };
        }
        if (userText.endsWith('?')) {
            return { understood: true, intent: 'question', slots: {}, reply: 'Good question!' };
        }
        return { understood: true, intent: state.stage === 'cooking' ? 'next_step' : 'answer', slots: {}, reply: 'ok' };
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
        const turn = await handleTurn(c, 'I finished step ' + i, ai.detectIntent, 'Would you like a dessert or another recipe?');
        const state = ai.seen[ai.seen.length - 1];
        assert.equal(state.stage, 'cooking');
        assert.equal(state.step.id, 'step' + i);
        if (i === 10) {
            assert.equal(turn.reply, 'Recipe complete! Would you like a dessert or another recipe?');
        }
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

test('not ready and a non-progress answer do not skip the current step', async () => {
    const c = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    await startCooking(c, ai);

    // Even if the detector mistakes this for progress, the user's refusal wins.
    const hold = await handleTurn(c, 'not ready', ai.detectIntent);
    assert.equal(hold.progressed, false);
    assert.equal(c.currentStep().id, 'step1');

    const answer = await handleTurn(c, 'The sauce is thin', async () => ({
        understood: true, intent: 'answer', slots: {}, reply: 'Let it simmer longer.',
    }));
    assert.equal(answer.progressed, false);
    assert.equal(c.currentStep().id, 'step1');

    const advance = await handleTurn(c, 'I finished step 1', ai.detectIntent);
    assert.equal(advance.progressed, true);
    assert.equal(c.currentStep().id, 'step2');
});

test('volunteered preferences fill multiple slots without asking them again', async () => {
    const c = new Conversation(['cuisine', 'diet', 'allergies']);
    const first = async () => ({
        understood: true,
        intent: 'answer',
        slots: { cuisine: 'thai', allergies: 'peanuts' },
        reply: 'Thai food without peanuts. What diet do you follow?',
    });
    await handleTurn(c, 'Thai food, but I am allergic to peanuts', first);
    assert.equal(c.nextQuestion(), 'diet');
    assert.equal(c.answers.allergies, 'peanuts');

    const second = async () => ({
        understood: true, intent: 'answer', slots: { diet: 'vegetarian' }, reply: 'I have your preferences.',
    });
    await handleTurn(c, 'vegetarian', second);
    assert.equal(c.nextQuestion(), null);
    assert.equal(c.wasAsked('allergies'), false);
});

test('malformed recipe steps leave the dish unselected and ask for a retry', async () => {
    const badSteps = [undefined, [], { instruction: 'Boil water' },
        [{ id: 'one', instruction: '', question: 'Done?' }],
        [{ id: 'one', instruction: 'Boil water', question: ' ' }]];

    for (const steps of badSteps) {
        const c = new Conversation(['cuisine']);
        c.setAnswer('cuisine', 'thai');
        const detectIntent = async () => ({
            understood: true, intent: 'answer', slots: { dish: 'pad thai' }, ingredients: ['200 g rice noodles'], steps, reply: 'Pad Thai it is!',
        });
        const turn = await handleTurn(c, 'pad thai please', detectIntent);
        assert.equal(turn.stage, 'questions');
        assert.equal(turn.complete, false);
        assert.equal(turn.progressed, false);
        assert.match(turn.reply, /try.*recipe again/i);
        assert.equal(c.chosenDish, null);
        assert.deepEqual(c.steps, []);
    }
});

test('changing dishes during cooking or closing keeps saved preferences', async () => {
    for (const finishSteps of [0, STEPS.length]) {
        const c = new Conversation(['cuisine']);
        const ai = makeFakeAI();
        await startCooking(c, ai);
        for (let i = 0; i < finishSteps; i++) {
            await handleTurn(c, `I finished step ${i + 1}`, ai.detectIntent);
        }

        const turn = await handleTurn(c, 'I want a different recipe', ai.detectIntent);
        assert.equal(turn.stage, 'questions');
        assert.equal(c.answers.cuisine, 'thai');
        assert.equal(c.nextQuestion(), null);
        assert.equal(c.chosenDish, null);
        assert.equal(c.stepIndex, 0);
        assert.deepEqual(c.steps, []);
    }
});

test('a closing answer finishes the session, then another recipe keeps preferences', async () => {
    const c = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    await startCooking(c, ai);
    for (let i = 1; i <= STEPS.length; i++) {
        await handleTurn(c, `I finished step ${i}`, ai.detectIntent);
    }
    assert.equal(c.stage, 'closing');

    const closing = await handleTurn(c, 'Thank you, that is all', ai.detectIntent);
    assert.equal(closing.stage, 'done');

    const another = await handleTurn(c, 'I want a different recipe', ai.detectIntent);
    assert.equal(another.stage, 'questions');
    assert.equal(c.answers.cuisine, 'thai');
    assert.equal(c.nextQuestion(), null);
    assert.equal(c.chosenDish, null);
});

test('cooking progress is isolated between two conversations', async () => {
    const first = new Conversation(['cuisine']);
    const second = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    await startCooking(first, ai);
    await startCooking(second, ai);

    await handleTurn(first, 'I finished step 1', ai.detectIntent);
    assert.equal(first.currentStep().id, 'step2');
    assert.equal(second.currentStep().id, 'step1');

    await handleTurn(second, 'not ready', ai.detectIntent);
    assert.equal(first.currentStep().id, 'step2');
    assert.equal(second.currentStep().id, 'step1');
});

test('a not understood answer does not skip a step', async () => {
    const c = new Conversation(['cuisine']);
    const ai = makeFakeAI();
    await startCooking(c, ai);

    const confused = async () => ({ understood: false, slots: {}, reply: 'Sorry?' });
    await handleTurn(c, 'blabla', confused);
    assert.equal(c.currentStep().id, 'step1');
});
