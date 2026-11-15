import { existsSync } from 'node:fs';
import { createServer } from './app.js';
import { loadConfig } from './config/loadConfig.js';
import { createClient, createDetectIntent } from './llm/llmService.js';

const port = Number(process.env.PORT) || 3000;
const config = loadConfig();
const client = createClient();

if (!client) {
    console.warn('GEMINI_API_KEY is not set: the bot will answer "The AI is not connected yet."');
}

if (!existsSync(new URL('../../frontend/dist/index.html', import.meta.url))) {
    console.warn('frontend/dist is missing: run "npm run build" in the project root, until then only /health and /ws work.');
}

const server = createServer({
    questions: config.questions,
    fallback: config.fallback,
    greeting: config.greeting,
    closingPrompt: config.questionText?.[config.closingQuestion],
    detectIntent: client ? createDetectIntent({ config, client }) : undefined,
});

server.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
});

function shutdown(signal) {
    console.log(`${signal} received, shutting down server...`);
    server.close(() => {
        console.log('Server closed');
        process.exit(0);
    });
    setTimeout(() => {
        console.error('Forced shutdown after timeout');
        process.exit(1);
    }, 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM')); // Azure stops the app
process.on('SIGINT', () => shutdown('SIGINT'));   // you press Ctrl+C
