# Running Fourloop in production

One Node.js app serves both the React UI and the WebSocket API (`/ws`) on the same port.

## Requirements
- Node.js 22.12 or newer
- npm (comes with Node)
- A Gemini API key (optional: without it the bot answers "The AI is not connected yet.")

## Environment variables
| Name | Required | Meaning |
|---|---|---|
| `PORT` | no (default 3000) | Port the server listens on. Azure sets it automatically. |
| `GEMINI_API_KEY` | for real answers | Your Google Gemini API key. Locally put it in `backend/.env` (ignored by Git); on Azure add it under App Service → Environment variables. Never commit it. |

## Build and start
```bash
npm --prefix backend ci
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix backend start
```

## Check that it runs
- `GET /health` returns `{"status":"ok","uptime":...}`
- Opening the server URL shows the chat with Chef Luigi's greeting.

## Stopping
The server shuts down cleanly on SIGTERM (Azure restart) and Ctrl+C.