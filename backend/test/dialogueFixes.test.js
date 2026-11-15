import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';

const STEPS = [
    { id: 'prep', instruction: 'Cut the tofu.', question: 'Is it cut?' },
    { id: 'plating', instruction: 'Plate the dish.', question: 'How does it look?' },
];

function cookingConversation() {
    const c = new Conversation(['cuisine']);
    c.setAnswer('cuisine', 'spanish');
    c.setDishOptions(['tapas']);
    c.chooseDish(0, STEPS);
    return c;
}

const ai = (intent, reply) => async () => ({ understood: true, intent, slots: {}, reply });

test('the step text from the AI is not shown twice', async () => {
    const c = cookingConversation();
    const turn = await handleTurn(c, 'done', ai('next_step', 'Great! Step 2/2: something the AI made up. Ready?'));
    assert.equal(turn.reply, 'Great! Step 2/2: Plate the dish. How does it look?');
});

test('a normal answer on the last step finishes the recipe', async () => {
    const c = cookingConversation();
    c.nextStep(); // now on the last step
    const turn = await handleTurn(c, 'tasty', ai('answer', 'Glad you liked it!'));
    assert.equal(turn.stage, 'closing');
    assert.ok(turn.reply.startsWith('Recipe complete!'));
});

test('a step number the AI made up is replaced by the real current step', async () => {
    const c = cookingConversation();
    c.nextStep(); // the app is on step 2
    const turn = await handleTurn(c, 'go back one step', ai('question', 'No problem! Step 1/2: Cut the tofu. Is it cut?'));
    assert.equal(turn.progressed, false);
    assert.equal(turn.reply, 'No problem! Step 2/2: Plate the dish.');
});

test('a normal cooking answer without a step number is left alone', async () => {
    const c = cookingConversation();
    const turn = await handleTurn(c, 'can I use tempeh?', ai('question', 'Yes, tempeh works well here.'));
    assert.equal(turn.reply, 'Yes, tempeh works well here.');
});
