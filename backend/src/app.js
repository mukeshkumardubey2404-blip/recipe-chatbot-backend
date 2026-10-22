import http from 'node:http';
import express from  'express';


export function createServer() {
    const app = express();

    app.get('/', (req, res) => {
        res.send('Chatbot  server is running');
    });
    return http.createServer(app);
}
