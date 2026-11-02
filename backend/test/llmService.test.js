import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModelReply, createDetectIntent, createClient } from '../src/llm/llmService.js';

const CONFIG = {
    topic: 'cooking and recipes',
    persona: 'Chef Luigi',
    tone: 'warm',
    goals: ['Collect preferences'],
    questions: ['cuisine', 'diet', 'servings'],
    llm: { model: 'gpt-4o-mini', historyLimit: 2 },
};

// Fake OpenAI client: records the request and returns a fixed answer.
function fakeClient(content) {
    const calls = [];
    return {
        calls,
        chat: { completions: { create: async (req) => { calls.push(req); return { choices: [{ message: { content } }] }; } } },
    };
}

test('parseModelReply keeps only known questions and drops empty values', () => {
    const result = parseModelReply(
        JSON.stringify({ intent: 'answer', slots: { cuisine: ' Italian ', colour: 'blue', diet: '' }, reply: 'Nice!' }),
        CONFIG.questions,
    );
    assert.deepEqual(result, { understood: true, intent: 'answer', slots: { cuisine: 'Italian' }, reply: 'Nice!' });
});

test('parseModelReply maps the unknown intent to understood: false', () => {
    const result = parseModelReply('{"intent":"unknown","slots":{},"reply":"Could you rephrase?"}', CONFIG.questions);
    assert.equal(result.understood, false);
    assert.equal(result.intent, 'unknown');
});

test('parseModelReply throws when the intent is missing', () => {
    assert.throws(() => parseModelReply('{"reply":"Hi"}', CONFIG.questions), /intent/);
});

test('parseModelReply throws on bad output', () => {
    assert.throws(() => parseModelReply('not json', CONFIG.questions), /invalid JSON/);
    assert.throws(() => parseModelReply('{"intent":"answer"}', CONFIG.questions), /reply/);
});

test('detectIntent sends prompt, limited history and user text', async () => {
    const client = fakeClient('{"intent":"answer","slots":{"diet":"vegan"},"reply":"Vegan it is! How many people?"}');
    const detectIntent = createDetectIntent({ config: CONFIG, client });

    const result = await detectIntent('I am vegan', {
        answers: { cuisine: 'italian' },
        missing: ['diet', 'servings'],
        history: [
            { sender: 'bot', text: 'old 1' },
            { sender: 'user', text: 'italian' },
            { sender: 'bot', text: 'Any diet?' },
        ],
    });

    assert.deepEqual(result.slots, { diet: 'vegan' });
    const req = client.calls[0];
    assert.equal(req.model, 'gpt-4o-mini');
    assert.equal(req.messages[0].role, 'system');
    assert.deepEqual(req.messages.slice(1), [
        { role: 'user', content: 'italian' },
        { role: 'assistant', content: 'Any diet?' },
        { role: 'user', content: 'I am vegan' },
    ]);
});

test('detectIntent throws when the model returns nothing', async () => {
    const detectIntent = createDetectIntent({ config: CONFIG, client: fakeClient('') });
    await assert.rejects(() => detectIntent('hi', {}), /empty/);
});

test('createClient returns null without a token', () => {
    assert.equal(createClient(''), null);
});
