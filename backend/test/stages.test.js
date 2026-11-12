import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';

function finishedConversation() {
    const c = new Conversation(['cuisine', 'diet']);
    c.setAnswer('cuisine', 'Italian');
    c.setAnswer('diet', 'vegan');
    return c;
}

test('starts in the questions stage', () => {
    const c = new Conversation(['cuisine']);
    assert.equal(c.stage, 'questions');
});

test('cannot offer dishes before all questions are answered', () => {
    const c = new Conversation(['cuisine', 'diet']);
    c.setAnswer('cuisine', 'Italian');
    assert.equal(c.setDishOptions(['Pasta', 'Risotto', 'Pizza']), false);
    assert.equal(c.stage, 'questions');
});

test('choosing a dish moves to cooking', () => {
    const c = finishedConversation();
    assert.equal(c.setDishOptions(['Pasta', 'Risotto', 'Pizza']), true);
    assert.equal(c.stage, 'choose_dish');

    assert.equal(c.chooseDish(5, []), false);
    assert.equal(c.chooseDish(1, ['Boil water', 'Cook rice']), true);
    assert.equal(c.chosenDish, 'Risotto');
    assert.equal(c.stage, 'cooking');
});

test('steps come one by one and the last one ends the recipe', () => {
    const c = finishedConversation();
    c.setDishOptions(['Pasta']);
    c.chooseDish(0, ['Boil water', 'Add pasta']);

    assert.equal(c.nextStep(), 'Boil water');
    assert.equal(c.stage, 'cooking');
    assert.equal(c.nextStep(), 'Add pasta');
    assert.equal(c.stage, 'closing');
    assert.equal(c.nextStep(), null);
});

test('reset goes back to the questions stage', () => {
    const c = finishedConversation();
    c.setDishOptions(['Pasta']);
    c.chooseDish(0, ['Boil water']);
    c.reset();
    assert.equal(c.stage, 'questions');
    assert.equal(c.chosenDish, null);
    assert.deepEqual(c.steps, []);
});