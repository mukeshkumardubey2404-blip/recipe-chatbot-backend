import OpenAI from 'openai';
import { buildSystemPrompt } from './prompt.js';

// GitHub Models speaks the OpenAI API, so the official SDK works with a GitHub token.
export const GITHUB_MODELS_URL = 'https://models.github.ai/inference';

export function createClient(token = process.env.GITHUB_TOKEN) {
    if (!token) {
        return null;
    }
    return new OpenAI({ baseURL: GITHUB_MODELS_URL, apiKey: token });
}

// Turns the raw model text into { understood, intent, slots, reply }. Throws if the output is unusable.
export function parseModelReply(text, questions) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error('LLM returned invalid JSON');
    }
    if (!data || typeof data.reply !== 'string' || data.reply.trim() === '') {
        throw new Error('LLM reply is missing the "reply" field');
    }
    if (typeof data.intent !== 'string' || data.intent === '') {
        throw new Error('LLM reply is missing the "intent" field');
    }

    const slots = {};
    if (data.slots && typeof data.slots === 'object') {
        for (const [name, value] of Object.entries(data.slots)) {
            if (questions.includes(name) && value !== null && value !== undefined && `${value}`.trim() !== '') {
                slots[name] = `${value}`.trim();
            }
        }
    }

    return {
        understood: data.intent !== 'unknown',
        intent: data.intent,
        slots,
        reply: data.reply.trim(),
    };
}

// Returns a detectIntent(userText, state) function for createServer({ detectIntent }).
// state = { answers, missing, history? } where history is [{ sender, text }].
export function createDetectIntent({ config, client }) {
    if (!client) {
        throw new Error('createDetectIntent needs an OpenAI client (is GITHUB_TOKEN set?)');
    }
    const model = config.llm.model;
    const historyLimit = config.llm.historyLimit ?? 10;

    return async function detectIntent(userText, state = {}) {
        const history = (state.history || []).slice(-historyLimit).map((m) => ({
            role: m.sender === 'bot' ? 'assistant' : 'user',
            content: m.text,
        }));

        const completion = await client.chat.completions.create({
            model,
            temperature: 0.3,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: buildSystemPrompt(config, state) },
                ...history,
                { role: 'user', content: userText },
            ],
        });

        const text = completion?.choices?.[0]?.message?.content;
        if (!text) {
            throw new Error('LLM returned an empty response');
        }
        return parseModelReply(text, config.questions);
    };
}
