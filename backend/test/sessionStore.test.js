import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SessionStore} from '../src/sessions/sessionStore.js';

test('stores messages in order with sender, text and timestamp', () => {
    const store = new SessionStore();
    const id = store.create();
    store.addMessage(id, 'user','hello');
    store.addMessage(id, 'bot', 'hi there');

    const messages = store.getMessages(id);
    assert.equal(messages.length, 2);
    assert.equal(messages[0].sender, 'user');
    assert.equal(messages[1].text, 'hi there');
    assert.ok(messages[0].timestamp);
});

test('reset clears the messages but keeps the session',() => {
    const store = new SessionStore();
    const id = store.create();
    store.addMessage(id, 'user', 'hello');
    store.reset(id);
    assert.equal(store.getMessages(id).length, 0);
    store.addMessage(id, 'user', 'again');
    assert.equal(store.getMessages(id).length, 1);
});

test('adding to an unknown session throws an error', () => {
    const store = new SessionStore();
    assert.throws(() => store.addMessage('nope', 'user', 'hello'));
});

test('optional recipe and notice fields are stored only on bot messages', () => {
    const store = new SessionStore();
    const id = store.create();
    const recipe = { title: 'Pasta', ingredients: ['200 g pasta'], steps: ['Boil the pasta'] };
    const plain = store.addMessage(id, 'bot', 'Hello');
    const detailed = store.addMessage(id, 'bot', 'Let us cook', { recipe });
    const clarification = store.addMessage(id, 'bot', 'Which cuisine?', { notice: 'clarification' });
    const user = store.addMessage(id, 'user', 'Italian', { notice: 'restart' });

    assert.equal(plain.recipe, undefined);
    assert.equal(plain.notice, undefined);
    assert.deepEqual(detailed.recipe, recipe);
    assert.equal(clarification.notice, 'clarification');
    assert.equal(user.notice, undefined);
    assert.deepEqual(store.getMessages(id), [plain, detailed, clarification, user]);
});
