# Usage guide

How to use the Fourloop recipe chatbot. The bot is Chef Luigi, and it helps you pick a recipe and then cook it step by step.

## How a conversation goes

1. **Questions.** Chef Luigi asks about 22 short questions, one at a time: for example cuisine, meal type, diet, allergies, time and ingredients. Answer in your own words. Short answers like "Italian" or "vegetarian" work fine.
2. **Suggestion.** When all questions are answered, the bot suggests one dish. Say yes to cook it, or say no or "something else" and it suggests a different one.
3. **Cooking.** The bot shows the recipe steps one at a time. Write "next" or "done" when you finished a step. It will not move on until you do.
4. **Closing.** At the end you can ask for dessert or another recipe.

## What you can say

- **"I don't mind" or "you choose"** saves "any" for that question.
- **"I don't know"** gets suggestions or an easier question.
- **Allergies, diets and dislikes** are remembered and respected in the options and the recipe.
- **Questions about cooking** ("what is pecorino?") are answered. While the questions phase is running, several of these in a row without answering can make the bot restart the chat, so answer the open question in between.
- **Anything off topic** is politely declined and the bot returns to the recipe.

## Buttons

- **Export chat** downloads the whole conversation as `chat-history.json`, with sender, text and time for every message.
- **Reset chat** clears the conversation and starts again with the greeting.

## When the bot does not understand

If it cannot understand you, it asks you to rephrase. After 3 failed messages in a row it starts the conversation over, and the greeting appears again.

## Other things to know

- Every message shows a timestamp.
- Messages can be up to 500 characters.
- If the connection drops, the page reconnects by itself and keeps the visible chat. If the server restarts, a fresh conversation begins.
- On a phone the layout adapts to the screen width.
