import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/loadConfig.js';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';

const config = loadConfig();

// answers whatever question is open, unless the user says "???"
async function fakeAi(userText, state) {
    if (userText === '???') {
        return { understood: false, slots: {}, reply: 'Sorry, could you rephrase?' };
    }
    const asked = state.missing[0];
    const next = state.missing[1];
    return { understood: true, slots: { [asked]: userText }, reply: next ? config.questionText[next] : 'All done!' };
}

test('runs through all questions without asking one twice', async () => {
    const convo = new Conversation(config.questions);
    const asked = [];
    let turn;

    for (let i = 0; i < config.questions.length; i++) {
        asked.push(convo.nextQuestion());
        turn = await handleTurn(convo, `answer ${i}`, fakeAi);
    }

    assert.ok(asked.length >= 21);
    assert.equal(new Set(asked).size, asked.length);
    assert.equal(turn.complete, true);
    assert.equal(turn.reply, 'All done!');
});

test('a misunderstood message keeps earlier answers and repeats the question', async () => {
    const convo = new Conversation(config.questions);
    await handleTurn(convo, 'italian', fakeAi);
    await handleTurn(convo, 'dinner', fakeAi);

    const turn = await handleTurn(convo, '???', fakeAi);

    assert.equal(turn.understood, false);
    assert.deepEqual(convo.answers, { cuisine: 'italian', meal_type: 'dinner' });
    assert.equal(convo.nextQuestion(), 'occasion');
});
