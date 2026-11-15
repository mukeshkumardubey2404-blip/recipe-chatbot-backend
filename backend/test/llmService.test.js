import OpenAI from 'openai';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModelReply, createDetectIntent, createClient, AI_ERROR_REPLY } from '../src/llm/llmService.js';
import { Conversation } from '../src/engine/conversation.js';
import { handleTurn } from '../src/engine/dialogue.js';

const CONFIG = {
    topic: 'cooking and recipes',
    persona: 'Chef Luigi',
    tone: 'warm',
    goals: ['Collect preferences'],
    questions: ['cuisine', 'diet', 'servings'],
    llm: { model: 'gpt-4o-mini', historyLimit: 2 },
};

function fakeClient(content) {
    const calls = [];
    const options = [];
    return {
        calls,
        options,
        chat: { completions: { create: async (req, opts) => { calls.push(req); options.push(opts); return { choices: [{ message: { content } }] }; } } },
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

test('parseModelReply throws on an unsupported intent', () => {
    assert.throws(() => parseModelReply('{"intent":"order_pizza","slots":{},"reply":"Pizza!"}', CONFIG.questions), /unsupported intent/);
});

test('parseModelReply accepts next_step', () => {
    const result = parseModelReply('{"intent":"next_step","slots":{},"reply":"Done!"}', CONFIG.questions);
    assert.equal(result.intent, 'next_step');
    assert.equal(result.understood, true);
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

function failingClient(error) {
    return { chat: { completions: { create: async () => { throw error; } } } };
}

test('detectIntent answers with a friendly message when the model returns nothing or bad JSON', async () => {
    for (const content of ['', 'not json', '{"intent":"order_pizza","reply":"Pizza!"}']) {
        const result = await createDetectIntent({ config: CONFIG, client: fakeClient(content) })('hi', {});
        assert.equal(result.reply, AI_ERROR_REPLY);
        assert.equal(result.aiError, true);
        assert.deepEqual(result.slots, {});
    }
});

test('detectIntent answers with a friendly message when the AI request fails', async () => {
    const error = Object.assign(new Error('Rate limit reached'), { status: 429 });
    const config = { ...CONFIG, fallback: { aiErrorReply: 'Kitchen is busy, try again!' } };
    const result = await createDetectIntent({ config, client: failingClient(error) })('hi', {});
    assert.equal(result.reply, 'Kitchen is busy, try again!');
    assert.equal(result.understood, false);
});

test('an AI failure keeps the answers and the current cooking step', async () => {
    const conversation = new Conversation(['cuisine']);
    conversation.setAnswer('cuisine', 'thai');
    conversation.setDishOptions(['pad thai']);
    conversation.chooseDish(0, [{ id: 'prep', instruction: 'Chop', question: 'Ready?' }, { id: 'cook', instruction: 'Fry', question: 'Hot?' }]);

    const detectIntent = createDetectIntent({ config: CONFIG, client: failingClient(new Error('timeout')) });
    const turn = await handleTurn(conversation, 'ok', detectIntent);

    assert.equal(turn.reply, AI_ERROR_REPLY);
    assert.equal(conversation.answers.cuisine, 'thai');
    assert.equal(conversation.currentStep().id, 'prep');
});

test('detectIntent limits how long it waits and how often it retries', async () => {
    const client = fakeClient('{"intent":"answer","slots":{},"reply":"Hi"}');
    await createDetectIntent({ config: CONFIG, client })('hi', {});
    assert.deepEqual(client.options[0], { timeout: 15000, maxRetries: 1 });

    const custom = fakeClient('{"intent":"answer","slots":{},"reply":"Hi"}');
    const config = { ...CONFIG, llm: { ...CONFIG.llm, timeoutMs: 5000, maxRetries: 0 } };
    await createDetectIntent({ config, client: custom })('hi', {});
    assert.deepEqual(custom.options[0], { timeout: 5000, maxRetries: 0 });
});

test('createClient returns null without a token', () => {
    assert.equal(createClient(''), null);
});


const STEPS = ['prep', 'sauce'];

test('parseModelReply passes the dish and its steps through', () => {
    const raw = JSON.stringify({
        intent: 'answer', slots: { dish: 'carbonara' }, reply: 'Great choice!',
        ingredients: [' 200 g pasta ', ' 2 eggs '],
        steps: [
            { id: 'prep', instruction: 'Chop the pancetta', question: 'Pancetta or bacon?' },
            { id: 'sauce', instruction: 'Mix eggs and cheese', question: 'How thick do you want the sauce?' },
        ],
    });
    const result = parseModelReply(raw, CONFIG.questions, STEPS);
    assert.equal(result.slots.dish, 'carbonara');
    assert.deepEqual(result.ingredients, ['200 g pasta', '2 eggs']);
    assert.deepEqual(result.steps[1], { id: 'sauce', instruction: 'Mix eggs and cheese', question: 'How thick do you want the sauce?' });
});

test('parseModelReply falls back to the default step ids when steps are missing', () => {
    const raw = '{"intent":"answer","slots":{"dish":"curry"},"reply":"Curry it is!"}';
    const result = parseModelReply(raw, CONFIG.questions, STEPS);
    assert.deepEqual(result.steps.map((s) => s.id), STEPS);
    assert.equal(result.steps[0].question, null);
    assert.equal(result.ingredients, null);
});

test('parseModelReply does not convert a malformed dish title into recipe text', () => {
    const result = parseModelReply(JSON.stringify({
        intent: 'answer', slots: { dish: { invalid: true } }, reply: 'Here is your recipe.',
        ingredients: ['200 g pasta'],
        steps: [{ id: 'prep', instruction: 'Boil pasta', question: 'How soft?' }],
    }), CONFIG.questions, ['prep']);
    assert.equal(result.slots.dish, undefined);
    assert.equal(result.ingredients, undefined);
    assert.equal(result.steps, undefined);
});

test('a broken AI reply is asked once more before giving up', async () => {
    const replies = ['not json', '{"intent":"answer","slots":{"cuisine":"thai"},"reply":"Thai it is!"}'];
    const calls = [];
    const client = { chat: { completions: { create: async (req) => {
        calls.push(req);
        return { choices: [{ message: { content: replies.shift() } }] };
    } } } };
    const result = await createDetectIntent({ config: CONFIG, client })('thai please', {});
    assert.equal(calls.length, 2);
    assert.equal(result.reply, 'Thai it is!');
    assert.deepEqual(result.slots, { cuisine: 'thai' });
});

test('a network error is not asked again on top of the client retries', async () => {
    let calls = 0;
    const error = Object.assign(new Error('Service Unavailable'), { status: 503 });
    const client = { chat: { completions: { create: async () => { calls += 1; throw error; } } } };
    const result = await createDetectIntent({ config: CONFIG, client })('hi', {});
    assert.equal(calls, 1);
    assert.equal(result.aiError, true);
});

test('parseModelReply reads JSON wrapped in a code block or a sentence', () => {
    const json = '{"intent":"answer","slots":{"cuisine":"thai"},"reply":"Thai it is!"}';
    for (const text of ['```json\n' + json + '\n```', 'Here you go: ' + json]) {
        const result = parseModelReply(text, ['cuisine']);
        assert.equal(result.reply, 'Thai it is!');
        assert.deepEqual(result.slots, { cuisine: 'thai' });
    }
    assert.throws(() => parseModelReply('no json here', ['cuisine']), /invalid JSON/);
});

test('a timeout is not asked a second time', async () => {
    let calls = 0;
    const client = { chat: { completions: { create: async () => {
        calls++;
        throw new OpenAI.APIConnectionTimeoutError();
    } } } };
    const detectIntent = createDetectIntent({ config: CONFIG, client });
    const result = await detectIntent('Italian please');
    assert.equal(calls, 1);
    assert.equal(result.aiError, true);
});
