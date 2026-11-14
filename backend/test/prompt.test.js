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

test('supplies readable wording for later questions and keeps field IDs out of replies', () => {
    const config = {
        ...CONFIG,
        questionText: {
            cuisine: 'Which cuisine would you like?',
            meal_type: 'Is this for breakfast, lunch, dinner or a snack?',
        },
    };
    const prompt = buildSystemPrompt(config, {
        answers: {}, missing: ['cuisine', 'meal_type'], stage: 'questions',
    });

    assert.match(prompt, /meal_type: Is this for breakfast, lunch, dinner or a snack\?/);
    assert.match(prompt, /Never show field IDs such as meal_type/);
});

test('captures other volunteered preferences without inventing missing answers', () => {
    const prompt = buildSystemPrompt(CONFIG, {
        answers: {}, missing: ['cuisine', 'diet', 'allergies'], stage: 'questions',
    });

    assert.match(prompt, /also store any other listed preferences or constraints/i);
    assert.match(prompt, /do not invent missing answers/i);
    assert.match(prompt, /next question that remains unanswered after these slots/i);
});

test('cooking prompt advances only on explicit progress and holds on questions', () => {
    const prompt = buildSystemPrompt(CONFIG, {
        answers: { cuisine: 'thai' }, missing: [], stage: 'cooking',
        step: { id: 'prep', instruction: 'Chop the vegetables', question: 'How fine?' },
    });

    assert.match(prompt, /next_step.*explicitly ask to continue or confirm/i);
    assert.match(prompt, /not ready or refuse this step.*do not move on/i);
    assert.match(prompt, /help or a substitution/i);
    assert.match(prompt, /different recipe.*change_dish/i);
});

test('closing prompt distinguishes another recipe, dessert and clarification', () => {
    const prompt = buildSystemPrompt(CONFIG, {
        answers: { cuisine: 'thai' }, missing: [], stage: 'closing',
    });

    assert.match(prompt, /another recipe.*change_dish/i);
    assert.match(prompt, /dessert.*intent "answer"/i);
    assert.match(prompt, /intent "question" for a clarification/i);
    assert.match(prompt, /keep their saved preferences/i);
});

test('asks for the steps list when a dish is picked', () => {
    const config = { persona: 'Chef', topic: 'cooking', tone: 'warm', goals: ['Cook'], cookingSteps: ['prep', 'sauce'] };
    const prompt = buildSystemPrompt(config, { answers: {}, missing: [] });
    assert.match(prompt, /exactly 2 objects/);
    assert.match(prompt, /prep, sauce/);
    assert.match(prompt, /ingredients.*nonempty ingredient strings including quantities/i);
    assert.match(prompt, /never just "Ready\?"/);
});

test('diet, allergies and dislikes are hard rules, also in question options', () => {
    const prompt = buildSystemPrompt(CONFIG, { answers: { diet: 'vegetarian' }, missing: ['main_protein'] });
    assert.match(prompt, /Diet, allergies and disliked ingredients are hard rules/);
    assert.match(prompt, /not even as an example option in a question/);
});

test('implied answers are stored and answered questions are not asked again', () => {
    const prompt = buildSystemPrompt(CONFIG, { answers: { cooking_method: 'bake' }, missing: ['equipment'] });
    assert.match(prompt, /clearly implies \(for example "bake" means they have an oven\)/);
    assert.match(prompt, /Never ask again about anything already listed/);
});

test('recipes use metric units and Celsius', () => {
    assert.match(buildSystemPrompt(CONFIG, {}), /metric units and degrees Celsius/);
});
