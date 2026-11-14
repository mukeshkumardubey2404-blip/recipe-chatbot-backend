// @ts-check

const MAX_MESSAGE_LENGTH = 500;

/**
 * @typedef {{ title: string, ingredients: string[], steps: string[], prepTime?: string, cookTime?: string }} RecipeData
 * @typedef {{ id?: string, sender: 'bot', text: string, timestamp: string, recipe?: RecipeData, notice?: 'clarification' | 'restart' }} BotMessage
 * @typedef {
 *   | { type: 'hello', sessionId: string }
 *   | { type: 'bot_message', message: BotMessage }
 *   | { type: 'reset_done' }
 *   | { type: 'error', message: string, code?: string }
 * } ServerEvent
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * @param {unknown} value
 * @returns {value is string[]}
 */
function isNonEmptyStringList(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);
}

/**
 * @param {unknown} value
 * @returns {RecipeData}
 */
function parseRecipe(value) {
  if (!isRecord(value)
    || !isNonEmptyString(value.title)
    || !isNonEmptyStringList(value.ingredients)
    || !isNonEmptyStringList(value.steps)
    || (value.prepTime !== undefined && !isNonEmptyString(value.prepTime))
    || (value.cookTime !== undefined && !isNonEmptyString(value.cookTime))) {
    throw new Error('Server sent an invalid recipe');
  }

  /** @type {RecipeData} */
  const recipe = {
    title: value.title,
    ingredients: value.ingredients,
    steps: value.steps,
  };
  if (typeof value.prepTime === 'string') recipe.prepTime = value.prepTime;
  if (typeof value.cookTime === 'string') recipe.cookTime = value.cookTime;
  return recipe;
}

/**
 * @param {string} text
 * @returns {string}
 */
export function serializeUserMessage(text) {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new RangeError(`Message must contain 1 to ${MAX_MESSAGE_LENGTH} characters`);
  }

  return JSON.stringify({ type: 'user_message', payload: { text: trimmed } });
}

/** @returns {string} */
export function serializeReset() {
  return JSON.stringify({ type: 'reset', payload: {} });
}

/**
 * @param {unknown} raw
 * @returns {ServerEvent}
 */
export function parseServerMessage(raw) {
  if (typeof raw !== 'string') {
    throw new Error('Server message is not text');
  }

  /** @type {unknown} */
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    throw new Error('Server sent invalid JSON');
  }

  if (!isRecord(event) || !isRecord(event.payload)) {
    throw new Error('Server sent an invalid event');
  }

  const { payload } = event;
  switch (event.type) {
    case 'hello':
      if (typeof payload.sessionId !== 'string' || !payload.sessionId) {
        throw new Error('Server hello is missing a session ID');
      }
      return { type: 'hello', sessionId: payload.sessionId };

    case 'bot_message': {
      const timestamp = payload.timestamp ?? event.timestamp;
      if (payload.sender !== 'bot' || typeof payload.text !== 'string' || typeof timestamp !== 'string') {
        throw new Error('Server sent an invalid bot message');
      }

      /** @type {BotMessage} */
      const message = { sender: 'bot', text: payload.text, timestamp };
      if (typeof payload.id === 'string') {
        message.id = payload.id;
      }
      if (payload.recipe !== undefined) {
        message.recipe = parseRecipe(payload.recipe);
      }
      if (payload.notice !== undefined) {
        if (payload.notice !== 'clarification' && payload.notice !== 'restart') {
          throw new Error('Server sent an invalid notice');
        }
        message.notice = payload.notice;
      }
      return { type: 'bot_message', message };
    }

    case 'reset_done':
      return { type: 'reset_done' };

    case 'error': {
      /** @type {{ type: 'error', message: string, code?: string }} */
      const error = {
        type: 'error',
        message: typeof payload.message === 'string' && payload.message
          ? payload.message
          : payload.code === 'rate_limited'
            ? 'You are sending messages too fast. Please wait a moment and try again.'
            : `Server error: ${typeof payload.code === 'string' ? payload.code : 'unknown'}`,
      };
      if (typeof payload.code === 'string') error.code = payload.code;
      return error;
    }

    default:
      throw new Error('Server sent an unsupported event');
  }
}
