import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { attachWebSocket } from './ws.js';
import { SessionStore } from './sessions/sessionStore.js';

// folder of this file (src), then up two levels to fourloop, then frontend/dist
const here = path.dirname(fileURLToPath(import.meta.url));
const defaultStaticDir = path.join(here, '..', '..', 'frontend', 'dist');

export function createServer(options = {}) {
    const app = express();

    const staticDir = options.staticDir || defaultStaticDir;

    app.get('/health', (req, res) => {
        res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
    });

    app.use(express.static(staticDir));

    app.get('/', (req, res) => {
        res.send('Chatbot server is running');
    });

    const server = http.createServer(app);
    attachWebSocket(server, new SessionStore(), options);
    return server;
}