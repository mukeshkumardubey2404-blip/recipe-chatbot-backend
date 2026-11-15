// @ts-check

import { useEffect, useRef, useState } from 'react';

/**
 * @typedef {object} MessageComposerProps
 * @property {(text: string) => boolean | void} onSend
 * @property {boolean} [disabled]
 * @property {import('react').RefObject<HTMLInputElement | null>} [inputRef]
 */

/** @param {MessageComposerProps} props */
export default function MessageComposer({ onSend, disabled = false, inputRef }) {
  const [draft, setDraft] = useState('');
  const localRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const ref = inputRef ?? localRef;

  // a disabled input loses focus, so give it back once the bot has answered
  useEffect(() => {
    if (!disabled) ref.current?.focus();
  }, [disabled, ref]);

  /** @param {import('react').FormEvent<HTMLFormElement>} event */
  function handleSubmit(event) {
    event.preventDefault();

    const text = draft.trim();
    if (disabled || text.length === 0) {
      return;
    }

    const sent = onSend(text);
    if (sent !== false) setDraft('');
  }

  return (
    <form className="d-flex gap-2" onSubmit={handleSubmit}>
      <label className="visually-hidden" htmlFor="chat-message">
        Message
      </label>
      <input
        ref={ref}
        id="chat-message"
        name="message"
        type="text"
        className="form-control rounded-pill px-4"
        placeholder="Type message..."
        maxLength={500}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        disabled={disabled}
      />
      <button
        className="btn btn-primary"
        type="submit"
        disabled={disabled || draft.trim().length === 0}
      >
        Send
      </button>
    </form>
  );
}
