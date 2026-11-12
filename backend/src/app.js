import http from 'node:http';
import express from 'express';
import {attachWebSocket}  from './ws.js';
import {SessionStore} from './sessions/sessionStore.js';


export function createServer(options={}) {
    const app = express();

    app.get('/', (req, res) => {
        res.send('Chatbot server is running');
    });

    app.get('/health', (req, res) => {
        res.json({status: 'ok', uptime: Math.round(process.uptime())});
    });
    const server = http.createServer(app);
    attachWebSocket(server, new SessionStore(), options);
    return server;
}
