import { readFileSync } from 'node:fs';

const CONFIG_URL = new URL('../../config/bot.config.json', import.meta.url);
const REQUIRED_FIELDS = ['topic', 'persona', 'tone', 'goals', 'greeting', 'questions', 'fallback', 'llm'];

export function loadConfig(url = CONFIG_URL) {
    const config = JSON.parse(readFileSync(url, 'utf8'));

    for (const field of REQUIRED_FIELDS) {
        if (config[field] === undefined) {
            throw new Error(`Missing "${field}" in bot config`);
        }
    }

    if (new Set(config.questions).size !== config.questions.length) {
        throw new Error('Duplicate question in bot config');
    }

    const texts = config.questionText || {};
    for (const name of config.questions) {
        if (config.questionText && !texts[name]) {
            throw new Error(`No questionText for "${name}"`);
        }
    }
    return config;
}
