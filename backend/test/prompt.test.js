import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt } from '../src/llm/prompt.js';

const CONFIG = {
    topic: 'cooking',
    persona: 'Chef Luigi',
    tone: 'warm',
    goals: ['Collect preferences']
};

test('puts persona, topic, tone and goals into the prompt', () => {
    const prompt = buildSystemPrompt(CONFIG, { answers: {}, missing: ['cuisine'] });

    assert.match(prompt, /Chef Luigi/);
    assert.match(prompt, /cooking/);
    assert.match(prompt, /warm/);
    assert.match(prompt, /- Collect preferences/);
});

test('lists the open questions and the answers so far', () => {
    const state = { answers: { cuisine: 'asian' }, missing: ['diet', 'servings'] };
    const prompt = buildSystemPrompt(CONFIG, state);

    assert.match(prompt, /still open.*: diet, servings/);
    assert.match(prompt, /\{"cuisine":"asian"\}/);
});

test('asks for the JSON shape with an intent', () => {
    const prompt = buildSystemPrompt(CONFIG, { answers: {}, missing: ['cuisine'] });

    assert.match(prompt, /"intent": "\.\.\.", "slots": \{\}, "reply": "\.\.\."/);
});

test('does not crash on an empty state', () => {
    const prompt = buildSystemPrompt(CONFIG, {});

    assert.match(prompt, /still open.*: none/);
});

test('says there are no open questions once everything is answered', () => {
    const prompt = buildSystemPrompt(CONFIG, { answers: { cuisine: 'asian' }, missing: [] });

    assert.match(prompt, /still open.*: none/);
});

test('tells the model the current question and its text', () => {
    const config = { ...CONFIG, questionText: { diet: 'Do you follow a diet?' } };
    const prompt = buildSystemPrompt(config, { answers: { cuisine: 'asian' }, missing: ['diet', 'servings'] });

    assert.match(prompt, /current question is "diet": Do you follow a diet\?/);
});

test('asks for the steps list when a dish is picked', () => {
    const config = { persona: 'Chef', topic: 'cooking', tone: 'warm', goals: ['Cook'], cookingSteps: ['prep', 'sauce'] };
    const prompt = buildSystemPrompt(config, { answers: {}, missing: [] });
    assert.match(prompt, /exactly 2 objects/);
    assert.match(prompt, /prep, sauce/);
    assert.match(prompt, /never just "Ready\?"/);
});
