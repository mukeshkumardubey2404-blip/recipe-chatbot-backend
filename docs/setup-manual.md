# Setup manual

How to install and run the Fourloop recipe chatbot on a computer without internet access to our servers. For how to talk to the bot, see [usage-guide.md](usage-guide.md).

## What you need

- Node.js 22.12 or newer (npm comes with it)
- A browser with WebSocket support (any current Chrome, Edge, Firefox or Safari)
- A Google Gemini API key. Optional: without it the app starts, but the bot only answers "The AI is not connected yet."

This is a Node.js project, not a Python one, so `requirements.txt` is only a list. Do not run `pip` on it.

## Install

Open a terminal in the project folder and install the locked dependencies. In Windows PowerShell use `npm.cmd`, in other shells `npm`:

```
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
```

If the computer is offline, run these two commands once on a computer with internet, then copy the whole project folder including `backend/node_modules` and `frontend/node_modules`. Node.js must be installed on the target computer.

## Set the API key

Copy `backend/.env.example` to `backend/.env` and put your key after `GEMINI_API_KEY=`. Git ignores this file, so the key is never committed.

## Start the app

The simplest way is the same one Azure uses: build the frontend once, then start one server that serves both the page and the WebSocket.

```
npm.cmd run build
npm.cmd start
```

Open http://localhost:3000/ in the browser. The chat shows Chef Luigi's greeting when it works. http://localhost:3000/health should return `{"status":"ok", ...}`.

For development you can also run the backend and the Vite dev server in two terminals:

```
npm.cmd --prefix backend start
npm.cmd --prefix frontend run dev
```

Then open the address Vite prints, usually http://localhost:5173/.

## Change the port

The server listens on port 3000. Set the `PORT` environment variable to use another one. In development, also change the proxy in `frontend/vite.config.js`.

## Change what the bot talks about

Persona, greeting, questions, cooking steps and fallback settings are in `backend/config/bot.config.json`. The server reads it when it starts, so restart it after a change. No code needs to change.

## Run the tests

```
npm.cmd test
npm.cmd --prefix frontend run lint
```

The tests use a scripted AI, so they need no API key.

## Deployment

The live version runs on Azure App Service. Settings and troubleshooting are in [deployment.md](deployment.md), and the live address is in `url.txt`.

## Common problems

| Problem | What to do |
| --- | --- |
| Page says "Disconnected" | The server is not running, or a proxy blocks WebSockets |
| Blank page or "Chatbot server is running" | The frontend is not built yet, run `npm.cmd run build` |
| Bot answers "The AI is not connected yet." | `GEMINI_API_KEY` is missing in `backend/.env`, add it and restart |
| Bot says it is having trouble thinking | Gemini is busy or the quota is used up, wait a minute |
