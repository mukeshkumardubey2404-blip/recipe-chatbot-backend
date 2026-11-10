# Fourloop Recipe Chatbot

Fourloop is our Internet Technologies group project. We are building a chatbot that helps someone choose a recipe and cook it step by step. The app uses a React frontend, a Node.js/Express backend, and WebSockets for the conversation.

The intended recipe flow has three parts: collect preferences such as diet, allergies, time, and available ingredients; suggest one matching dish, and offer a different one if the user is unsure, says no, or wants to change it while cooking; then guide the chosen recipe one step at a time. We also plan to support at least 21 meaningful question-and-answer turns in a representative conversation.

## Current progress

As of 5 November 2026, the main branch has the following parts in place:

| Area | Implemented so far |
| --- | --- |
| Frontend | React/Vite chat layout, controlled message input, connection status, timestamps, auto-scroll, and error text. The input trims messages and has a 500-character limit. A timestamp bug in the current message bubble still needs fixing before messages render correctly. |
| WebSocket client | Same-origin `ws://` or `wss://` URL generation, socket lifecycle handling, protocol message parsing, and chat session state. |
| Backend | Express server with `/health` and `/ws`, message validation, timestamped in-memory sessions, and a reset event. Each WebSocket session now uses the basic conversation engine. |
| Conversation engine | Question and answer tracking, an injectable intent detector, and a basic result summary are implemented. There are also state methods for dish choice and cooking steps, but the live message flow does not use those stages yet. |
| AI and bot config | `backend/config/bot.config.json` holds the persona, greeting, 22 questions with their texts, 10 cooking steps, fallback settings and the model, so the bot can change without code changes. `backend/src/llm/` sends each turn to Google Gemini and reads back JSON with the intent, the answers found and the reply. The bot asks the open questions in order, saves "any" when the user doesn't mind, suggests one dish, offers another if the user is unsure or wants to change it, and shows the cooking steps one at a time. Unclear messages get a rephrase request, and the chat restarts after 3 failed turns in a row. |
| Chat export | An Export chat button in the header downloads the conversation as `chat-history.json`, with sender, text and timestamp for each message. |
| Tests | Frontend session/socket tests and backend protocol, session, engine, health, and WebSocket tests. A 22-turn test uses a fake detector; it does not yet demonstrate a complete recipe conversation. |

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

Open the local URL shown by Vite, usually `http://localhost:5173/`. The backend runs on port 3000 by default, and `http://localhost:3000/health` should return `{"status":"ok"}`. During development, Vite proxies `/ws` to the backend on port 3000. If you change the backend port, update the proxy in `frontend/vite.config.js` too.

In Bash or other shells, use `npm` instead of `npm.cmd`. The root [`requirements.txt`](requirements.txt) is a list of Node/npm requirements; it is not a Python `pip` file.

## Run the checks

From the repository root:

```powershell
npm.cmd --prefix backend test
node --test frontend/test/chatSession.test.js frontend/test/socketClient.test.js
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

The frontend currently uses Node's built-in test runner, so it does not have a separate `npm test` script.

## Work still to do

- Connect ingredient checks and substitutions to the live conversation. Test 21+ meaningful recipe turns; the current 22-turn test uses scripted follow-up replies.
- Add a reset button to the frontend. The backend reset event exists, but there is no reset button yet.
- Fix the `timestamp` prop in `MessageBubble.jsx`. Frontend lint currently fails, and rendering a chat message throws an error. The bot-thinking indicator also needs to follow pending replies rather than just connection setup.
- Finish the UI states, accessibility checks, production setup, and Azure deployment. The notice work on a separate branch still needs review and integration.
- Make the AI more reliable (CHAT-12): restart after repeated turns without progress, check AI replies more strictly, and retry with a safe error message when the AI times out or hits a rate limit.
- Update `docs/protocol.md` to match the server's current event payloads.

There is no deployed URL yet. The local setup and test commands above are the current way to try the project.
