import { createServer } from './app.js';
import { loadConfig } from './config/loadConfig.js';
import { createClient, createDetectIntent } from './llm/llmService.js';

const port = Number(process.env.PORT) || 3000;
const config = loadConfig();
const client = createClient();

if (!client) {
    console.warn('GEMINI_API_KEY is not set: the bot will answer "The AI is not connected yet."');
}

createServer({
    questions: config.questions,
    fallback: config.fallback,
    greeting: config.greeting,
    detectIntent: client ? createDetectIntent({ config, client }) : undefined,
}).listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
});
