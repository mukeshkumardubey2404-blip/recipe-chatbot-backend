# Fourloop Recipe Chatbot

Fourloop is our Internet Technologies group project. We are building a chatbot that helps someone choose a recipe and cook it step by step. The app uses a React frontend, a Node.js/Express backend, and WebSockets for the conversation.

The intended recipe flow has three parts: collect preferences such as diet, allergies, time, and available ingredients; suggest three dishes and let the user choose or ask for alternatives; then guide the chosen recipe one step at a time. We also plan to support at least 21 meaningful question-and-answer turns in a representative conversation.

## Current progress

As of 5 November 2026, the main branch has the following parts in place:

| Area | Implemented so far |
| --- | --- |
| Frontend | React/Vite chat layout, controlled message input, connection status, timestamps, auto-scroll, and error text. The input trims messages and has a 500-character limit. A timestamp bug in the current message bubble still needs fixing before messages render correctly. |
| WebSocket client | Same-origin `ws://` or `wss://` URL generation, socket lifecycle handling, protocol message parsing, and chat session state. |
| Backend | Express server with `/health` and `/ws`, message validation, timestamped in-memory sessions, and a reset event. Each WebSocket session now uses the basic conversation engine. |
| Conversation engine | Question and answer tracking, an injectable intent detector, and a basic result summary are implemented. There are also state methods for dish choice and cooking steps, but the live message flow does not use those stages yet. |
| Tests | Frontend session/socket tests and backend protocol, session, engine, health, and WebSocket tests. A 22-turn test uses a fake detector; it does not yet demonstrate a complete recipe conversation. |

At the moment, the server starts without recipe questions or an AI provider. The live reply is `The AI is not connected yet.` Recipe suggestions and cooking instructions are still to be connected. Some related work exists on feature branches, but it is not part of the current main branch.

## Run locally

You need Node.js 22.12 or newer, npm, and a browser with WebSocket support. From the repository root, install the locked dependencies:

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
```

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

- Configure the server with a real AI provider and recipe questions, including dietary and allergy constraints.
- Connect the three-dish choice, alternatives, ingredient checks, substitutions, and cooking steps to the live conversation. Test 21+ meaningful recipe turns; the current 22-turn test uses scripted follow-up replies.
- Add transcript export and reset controls to the frontend. The backend reset event exists, but there is no reset button yet.
- Fix the `timestamp` prop in `MessageBubble.jsx`. Frontend lint currently fails, and rendering a chat message throws an error. The bot-thinking indicator also needs to follow pending replies rather than just connection setup.
- Finish the UI states, accessibility checks, production setup, and Azure deployment. The provider, question bank, export, and notice work on separate branches still needs review and integration.
- Update `docs/protocol.md` to match the server's current event payloads.

There is no deployed URL yet. The local setup and test commands above are the current way to try the project.
