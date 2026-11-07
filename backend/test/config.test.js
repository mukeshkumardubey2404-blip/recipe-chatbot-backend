import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from '../src/config/loadConfig.js';

function configFile(content) {
    const file = join(mkdtempSync(join(tmpdir(), 'bot-')), 'bot.config.json');
    writeFileSync(file, JSON.stringify(content));
    return pathToFileURL(file);
}

test('loads the default bot config', () => {
    const config = loadConfig();
    assert.equal(config.llm.model, 'gemini-3.5-flash-lite');
    assert.ok(config.questions.length > 0);
});

test('throws when a required field is missing', () => {
    assert.throws(() => loadConfig(configFile({ topic: 'cooking' })), /Missing "persona"/);
});

test('throws when the file does not exist', () => {
    assert.throws(() => loadConfig(new URL('./nope.json', import.meta.url)));
});

test('has at least 22 different questions, each with a text', () => {
    const config = loadConfig();

    assert.ok(config.questions.length >= 22);
    assert.equal(new Set(config.questions).size, config.questions.length);
    for (const name of config.questions) {
        assert.ok(config.questionText[name], `no text for ${name}`);
    }
});

test('throws on a duplicate question', () => {
    const config = { ...loadConfig(), questions: ['cuisine', 'diet', 'cuisine'] };
    assert.throws(() => loadConfig(configFile(config)), /Duplicate question/);
});

test('throws when a question has no text', () => {
    const config = { ...loadConfig(), questions: ['cuisine', 'mystery'] };
    assert.throws(() => loadConfig(configFile(config)), /No questionText for "mystery"/);
});

test('has 10 default cooking steps and a closing question', () => {
    const config = loadConfig();
    assert.equal(config.cookingSteps.length, 10);
    assert.equal(new Set(config.cookingSteps).size, 10);
    assert.ok(config.closingQuestion);
});
