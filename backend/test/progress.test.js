import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';

// Fake AI: "italian" answers the cuisine question, "what is umami?" is understood
// but answers nothing, anything else is not understood.
async function fakeDetectIntent(userText) {
    if (userText === 'italian') {
        return { understood: true, slots: { cuisine: 'italian' }, reply: 'Nice!' };
    }
    if (userText === 'what is umami?') {
        return { understood: true, slots: {}, reply: 'It is a savoury taste.' };
    }
    return { understood: false, slots: {}, reply: 'Sorry?' };
}

test('a new answer counts as progress and is saved as last success', async () => {
    const c = new Conversation(['cuisine', 'diet']);
    const turn = await handleTurn(c, 'italian', fakeDetectIntent);

    assert.equal(turn.progressed, true);
    assert.equal(c.lastSuccess.text, 'italian');
    assert.ok(c.lastSuccess.at);
});

test('an understood question without a new answer is no progress', async () => {
    const c = new Conversation(['cuisine', 'diet']);
    const turn = await handleTurn(c, 'what is umami?', fakeDetectIntent);

    assert.equal(turn.progressed, false);
    assert.equal(c.lastSuccess.text, 'what is umami?');
});

test('a not understood turn is no progress and keeps the old last success', async () => {
    const c = new Conversation(['cuisine', 'diet']);
    await handleTurn(c, 'italian', fakeDetectIntent);
    const turn = await handleTurn(c, 'blablabla', fakeDetectIntent);

    assert.equal(turn.progressed, false);
    assert.equal(c.lastSuccess.text, 'italian');
});

test('reset clears the last success', async () => {
    const c = new Conversation(['cuisine', 'diet']);
    await handleTurn(c, 'italian', fakeDetectIntent);
    c.reset();
    assert.equal(c.lastSuccess, null);
});