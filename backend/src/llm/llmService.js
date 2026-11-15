import OpenAI from 'openai';
import { buildSystemPrompt } from './prompt.js';

export const INTENTS = ['answer', 'question', 'next_step', 'unknown', 'change_dish'];

export const AI_ERROR_REPLY = "Sorry, I'm having trouble thinking right now. Please send that again in a moment.";

export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';

export function createClient(token = process.env.GEMINI_API_KEY) {
    if (!token) {
        return null;
    }
    return new OpenAI({ baseURL: GEMINI_URL, apiKey: token });
}

function readSteps(steps, ids) {
    const valid = Array.isArray(steps) && steps.length === ids.length
        && steps.every((s) => s && typeof s.instruction === 'string' && s.instruction.trim()
            && typeof s.question === 'string' && s.question.trim());
    return ids.map((id, i) => valid
        ? { id, instruction: steps[i].instruction.trim(), question: steps[i].question.trim() }
        : { id, instruction: null, question: null });
}

function readIngredients(ingredients) {
    if (!Array.isArray(ingredients) || ingredients.length === 0
        || !ingredients.every((item) => typeof item === 'string' && item.trim())) {
        return null;
    }
    return ingredients.map((item) => item.trim());
}

// the model sometimes wraps the JSON in a code block or adds a sentence around it
function jsonPart(text) {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    return start !== -1 && end > start ? text.slice(start, end + 1) : text;
}

export function parseModelReply(text, questions, cookingSteps = []) {
    let data;
    try {
        data = JSON.parse(jsonPart(text));
    } catch {
        throw new Error('LLM returned invalid JSON');
    }
    if (!data || typeof data.reply !== 'string' || data.reply.trim() === '') {
        throw new Error('LLM reply is missing the "reply" field');
    }
    if (typeof data.intent !== 'string' || data.intent === '') {
        throw new Error('LLM reply is missing the "intent" field');
    }
    if (!INTENTS.includes(data.intent)) {
        throw new Error(`LLM reply has an unsupported intent: ${data.intent}`);
    }

    const slots = {};
    if (data.slots && typeof data.slots === 'object') {
        for (const [name, value] of Object.entries(data.slots)) {
            if (name === 'dish' && typeof value !== 'string') continue;
            if ((questions.includes(name) || name === 'dish') && value != null && String(value).trim()) {
                slots[name] = String(value).trim();
            }
        }
    }

    const result = { understood: data.intent !== 'unknown', intent: data.intent, slots, reply: data.reply.trim() };
    if (slots.dish) {
        result.steps = readSteps(data.steps, cookingSteps);
        result.ingredients = readIngredients(data.ingredients);
    }
    return result;
}

export function createDetectIntent({ config, client }) {
    if (!client) {
        throw new Error('No AI client, check GEMINI_API_KEY');
    }
    const model = config.llm.model;
    const historyLimit = config.llm.historyLimit ?? 10;
    const limits = { timeout: config.llm.timeoutMs ?? 15000, maxRetries: config.llm.maxRetries ?? 1 };
    const errorReply = config.fallback?.aiErrorReply ?? AI_ERROR_REPLY;

    return async function detectIntent(userText, state = {}) {
        const history = (state.history || []).slice(-historyLimit).map((m) => ({
            role: m.sender === 'bot' ? 'assistant' : 'user',
            content: m.text,
        }));

        const ask = async () => {
            const completion = await client.chat.completions.create({
                model,
                temperature: 0.3,
                response_format: { type: 'json_object' },
                messages: [
                    { role: 'system', content: buildSystemPrompt(config, state) },
                    ...history,
                    { role: 'user', content: userText },
                ],
            }, limits);

            const text = completion?.choices?.[0]?.message?.content;
            if (!text) {
                throw new Error('LLM returned an empty response');
            }
            return parseModelReply(text, config.questions, config.cookingSteps);
        };

        try {
            try {
                return await ask();
            } catch (err) {
                // network errors and timeouts were already retried by the client; a broken reply often works on a second try
                if (err.status || err instanceof OpenAI.APIConnectionTimeoutError) throw err;
                console.error('AI reply rejected, asking once more:', err.message);
                return await ask();
            }
        } catch (err) {
            // counts as a failed turn, so repeated AI errors still end in the hard fallback restart
            console.error('AI request failed:', err.status ?? '', err.message);
            return { understood: false, intent: 'unknown', slots: {}, reply: errorReply, aiError: true };
        }
    };
}
