import  {test} from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/engine/conversation.js';

const QUESTIONS = ['cuisine', 'diet', 'servings'];

test('asks the questions in order until all are answered', () => {
    const convo = new Conversation(QUESTIONS);
    assert.equal(convo.nextQuestion(), 'cuisine');

    convo.setAnswer('cuisine', 'asian');
    assert.equal(convo.nextQuestion(), 'diet');

    convo.setAnswer('diet', 'vegan');
    convo.setAnswer('servings', 2);
    assert.equal(convo.nextQuestion(), null);
    assert.equal(convo.isComplete(), true);
});

test('ignores answers for unknown questions', () => {
    const convo = new Conversation(QUESTIONS);
    assert.equal(convo.setAnswer('favourite_colour', 'blue'), false);
    assert.deepEqual(convo.answers, {});
});

test('tracks asked questions and progress', () => {
    const convo = new Conversation(QUESTIONS);
    convo.markAsked('cuisine');
    convo.markAsked('cuisine');
    assert.equal(convo.wasAsked('cuisine'), true);
    assert.equal(convo.wasAsked('diet'), false);
    assert.deepEqual(convo.asked, ['cuisine']);

    convo.setAnswer('cuisine', 'european');
    assert.deepEqual(convo.progress(), { answered: 1, total: 3 });
});

test('reset clears answers and asked questions', () => {
    const convo = new Conversation(QUESTIONS);
    convo.setAnswer('cuisine', 'asian');
    convo.markAsked('cuisine');
    convo.reset();
    assert.deepEqual(convo.answers, {});
    assert.deepEqual(convo.asked, []);
    assert.equal(convo.nextQuestion(), 'cuisine');
});