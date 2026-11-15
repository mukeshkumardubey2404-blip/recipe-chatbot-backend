# Deployment (Azure App Service)

The app runs as one Node process: Express serves the built frontend and the WebSocket on `/ws` from the same host, so the browser connects to `wss://<app>.azurewebsites.net/ws` with no extra setup.

## App Service settings

| Setting | Value |
| --- | --- |
| Publish | Code |
| Runtime stack | Node 22 LTS |
| Operating system | Linux |
| Pricing plan | Basic B1 |
| Region | Spain Central |
| Configuration → Web sockets | On |
| Configuration → HTTPS Only | On |
| Startup command | `npm start` (the default for Node) |

Environment variables (App settings):

| Name | Value |
| --- | --- |
| `GEMINI_API_KEY` | the Gemini key, never committed to Git |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `true`, so Azure runs `npm run build` after each deploy |

Azure sets `PORT` itself and the server reads it. Without `GEMINI_API_KEY` the bot answers "The AI is not connected yet.", and the log says so at startup.

## Build and start

From the repository root:

```powershell
npm.cmd run build   # installs backend and frontend, builds frontend/dist
npm.cmd start       # starts the backend, which also serves frontend/dist
```

If `frontend/dist` is missing, the server logs a warning and only `/health` and `/ws` work.

## Check a deployment

```powershell
npm.cmd run smoke -- https://<app>.azurewebsites.net
```

The script checks `/health`, that `/` serves the built frontend, that `wss://.../ws` sends `hello` and the greeting, and that the AI answers one message. Every line must say `ok`.

## Notes on the plan

The app runs on Basic B1, which has no daily CPU quota like the free plan. Open the URL once before presenting to make sure the app is awake.

The deployed version is the build from Sunday morning, 15 Nov. Later conversation fixes are on branch history only and were not redeployed.

## Troubleshooting

| Problem | Check |
| --- | --- |
| Page loads but says "Disconnected" | Web sockets must be On in Configuration, then restart the app |
| Bot answers "The AI is not connected yet." | `GEMINI_API_KEY` is missing in App settings, then restart |
| Blank page or "Chatbot server is running" | The build didn't run: `SCM_DO_BUILD_DURING_DEPLOYMENT` must be `true`, check the deployment log |
| "Application Error" | Open Log stream in the Azure portal, the startup lines show the cause |
| Bot says it's having trouble thinking | Gemini is busy or the key's quota is used up; wait a minute and try again |
