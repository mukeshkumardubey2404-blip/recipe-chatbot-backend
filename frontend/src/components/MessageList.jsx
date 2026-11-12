import { useEffect, useRef } from 'react';
import MessageBubble from './MessageBubble';
import TypingIndicator from './TypingIndicator';

const MessageList = ({ messages, isThinking }) => {
    const bottomRef = useRef(null);
    const visibleMessages = messages ?? [];

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, isThinking]);

    if (visibleMessages.length === 0 && !isThinking) {
        return <p className="text-muted text-center m-auto">Conversation is empty...</p>;
    }

    return (
        <ul
            className="list-unstyled p-0 m-0 w-100"
            role="log"
            aria-live="polite"
            aria-label="Chat message history"
            tabIndex={0}
        >
            {visibleMessages.map((msg, index) => (
                <li key={msg.id || index} className="mb-3">
                    <MessageBubble
                        text={msg.text}
                        sender={msg.sender}
                        timestamp={msg.timestamp}
                        recipe={msg.recipe}
                    />
                </li>
            ))}
            {isThinking && (
                <li>
                    <TypingIndicator />
                </li>
            )}
            <li ref={bottomRef} style={{ listStyle: 'none' }} aria-hidden="true" />
        </ul>
    );
};

export default MessageList;
