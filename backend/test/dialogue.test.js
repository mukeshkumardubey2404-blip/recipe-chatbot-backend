import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';

function fakeDetectIntent(answersByText) {
    return async (userText) => {
        const slots = answersByText[userText];
        if (!slots) {
            return { understood: false, intent: 'unknown', slots: {}, reply: 'Sorry, could you rephrase that?' };
        }
        return { understood: true, intent: 'answer', slots, reply: 'Got it!' };
    };
}

test('stores the answers the AI found and moves to the next question', async () => {
    const convo = new Conversation(['cuisine', 'diet']);
    const ai = fakeDetectIntent({ 'asian please': { cuisine: 'asian' } });

    const turn = await handleTurn(convo, 'asian please', ai);

    assert.equal(turn.understood, true);
    assert.equal(turn.reply, 'Got it!');
    assert.equal(convo.answers.cuisine, 'asian');
    assert.equal(convo.nextQuestion(), 'diet');
    assert.equal(convo.wasAsked('diet'), true);
});

test('does not change the state when the AI did not understand', async () => {
    const convo = new Conversation(['cuisine', 'diet']);
    const ai = fakeDetectIntent({});

    const turn = await handleTurn(convo, 'blablabla', ai);

    assert.equal(turn.understood, false);
    assert.deepEqual(convo.answers, {});
});

test('reports complete when the last answer arrives', async () => {
    const convo = new Conversation(['cuisine', 'diet']);
    const ai = fakeDetectIntent({
        'asian': { cuisine: 'asian' },
        'vegan': { diet: 'vegan' },
    });

    await handleTurn(convo, 'asian', ai);
    const turn = await handleTurn(convo, 'vegan', ai);

    assert.equal(turn.complete, true);
});