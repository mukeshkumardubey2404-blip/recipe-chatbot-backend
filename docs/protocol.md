# WebSocket protocol

The browser connects to `/ws` (`wss://` on Azure, `ws://` locally).
Every frame is JSON: `{ "type": "...", "payload": { ... }, "timestamp": "ISO 8601" }`.
The server sets `timestamp`; the browser shows it in local time.

## Browser to server

| type | payload | meaning |
| --- | --- | --- |
| user_message | { "text": "..." } | what the user typed, max 500 characters |
| reset | {} | clear the conversation and start over |

## Server to browser

| type | payload | meaning |
| --- | --- | --- |
| hello | { "sessionId": "..." } | sent once when the socket opens |
| bot_message | { "id", "sender": "bot", "text", "timestamp" } | a bot reply |
| reset_done | {} | history cleared; a new greeting follows |
| error | { "code", "message" } | bad_json, bad_shape, unknown_type, empty_text, too_long, server_error |

## Example

```json
{ "type": "user_message", "payload": { "text": "I want a large pizza" } }
```