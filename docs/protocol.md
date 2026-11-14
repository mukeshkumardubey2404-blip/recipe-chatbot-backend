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
| bot_message | { "sender": "bot", "text", "timestamp", "recipe"?, "notice"? } | a bot reply with optional recipe or fallback metadata |
| reset_done | {} | history cleared; a new greeting follows |
| error | { "code", "message"? } | protocol and session errors; provider errors are covered by CHAT-12 |

When a dish is selected, `bot_message.payload.recipe` contains `title` (a
nonempty string), `ingredients` (nonempty string array), and `steps` (nonempty
string array of cooking instructions). Ordinary bot replies omit `recipe`.

`bot_message.payload.notice` is `clarification` when the user's answer needs
rephrasing, or `restart` when repeated failed turns reset the conversation.
Provider failures are not labeled as unclear user input. Ordinary replies omit
`notice`. Clients that only display `text` can continue to do so.

## Example

```json
{ "type": "user_message", "payload": { "text": "I want a large pizza" } }
```
