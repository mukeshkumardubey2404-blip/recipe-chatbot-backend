# Fourloop Recipe Chatbot

Fourloop is our Internet Technologies group project. We are building a chatbot that helps someone choose a recipe and cook it step by step. The app uses a React frontend, a Node.js/Express backend, and WebSockets for the conversation.

The intended recipe flow has three parts: collect preferences such as diet, allergies, time, and available ingredients; suggest one matching dish, and offer a different one if the user is unsure, says no, or wants to change it while cooking; then guide the chosen recipe one step at a time. The bot asks 22 questions before it suggests a dish, so a normal conversation has more than 20 question-and-answer turns.

## Current progress

As of 16 November 2026, the project has the following parts in place:

| Area | Implemented so far |
| --- | --- |
| Frontend | React/Vite chat layout, controlled message input, connection status, sender labels, timestamps, auto-scroll, error and fallback notices, a recipe summary card, and a Reset button. The input trims messages, has a 500-character limit and keeps focus after each reply. |
| WebSocket client | Same-origin `ws://` or `wss://` URL generation, socket lifecycle handling, protocol message parsing, and chat session state. A dropped connection reconnects with growing delays and keeps the visible chat. |
| Backend | Express server with `/health` (status and uptime) and `/ws`, message validation, an origin check, rate and session limits, timestamped in-memory sessions, and a reset event. It serves the built React frontend from `frontend/dist` and shuts down gracefully on SIGTERM or SIGINT. Each WebSocket session uses the conversation engine. |
| Conversation engine | Question and answer tracking, an injectable intent detector, dish choice, and cooking-step state are connected to the WebSocket conversation. The bot advances a cooking step only when the user is ready. |
| AI and bot config | `backend/config/bot.config.json` holds the persona, greeting, 22 questions with their texts, 10 cooking steps, fallback settings and the model, so the bot can change without code changes. `backend/src/llm/` sends each turn to Google Gemini and reads back JSON with the intent, the answers found and the reply. The bot asks the open questions in order, saves "any" when the user doesn't mind, suggests one dish, offers another if the user is unsure or wants to change it, and shows the cooking steps one at a time. Unclear messages get a rephrase request, "I don't know" gets a helper question or suggestions, answer options respect the diet, and the chat restarts after 3 failed turns in a row. |
| Chat export | An Export chat button in the header downloads the conversation as `chat-history.json`, with sender, text and timestamp for each message. |
| Tests | Frontend session, socket, reconnect, message UI, UI state, export and production build tests, end-to-end flow tests against the real server, plus backend protocol, session, engine, health, WebSocket, and production smoke tests. A scripted full recipe scenario covers preferences, dish choice, cooking, and closing; it does not verify a live AI provider. |

The server loads the bot config when it starts. With `GEMINI_API_KEY` set in `backend/.env`, it answers through Gemini. Without a key it still starts, logs a warning and replies `The AI is not connected yet.`

## Run locally

You need Node.js 22.12 or newer, npm, and a browser with WebSocket support. From the repository root, install the locked dependencies:

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
```

To use the AI, copy `backend/.env.example` to `backend/.env` and put your Gemini API key after `GEMINI_API_KEY=`. Git ignores `.env`, so the key never ends up in the repository.

Start the backend and frontend in separate terminals:

```powershell
npm.cmd --prefix backend start
```

```powershell
npm.cmd --prefix frontend run dev
```

Open the local URL shown by Vite, usually `http://localhost:5173/`. The backend runs on port 3000 by default, and `http://localhost:3000/health` returns `status` and an `uptime` value in seconds. During development, Vite proxies `/ws` to the backend on port 3000. If you change the backend port, update the proxy in `frontend/vite.config.js` too.

To run it the way Azure does, build once and start from the root, then open `http://localhost:3000/`:

```powershell
npm.cmd run build
npm.cmd start
```

In Bash or other shells, use `npm` instead of `npm.cmd`. The root [`requirements.txt`](requirements.txt) is a list of Node/npm requirements; it is not a Python `pip` file.

## Run the checks

From the repository root:

```powershell
npm.cmd test
npm.cmd --prefix frontend run lint
```

`npm.cmd test` runs the backend and frontend suites. The frontend flow tests start the real backend on a free port with a scripted AI, so they need no API key.

## Deployment

The app runs on Azure App Service (Linux, Node 22, Basic B1, region Spain Central) as one process that serves the frontend and `/ws` from the same host. Settings, environment variables and the smoke test are in [`docs/deployment.md`](docs/deployment.md). The live URL is in [`url.txt`](url.txt). Install and run steps for another computer are in [`docs/setup-manual.md`](docs/setup-manual.md), and how to use the bot is in [`docs/usage-guide.md`](docs/usage-guide.md).
