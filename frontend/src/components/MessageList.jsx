import { useEffect, useRef } from 'react';
import MessageBubble from './MessageBubble';
import { useEffect, useRef } from 'react';
import TypingIndicator from './TypingIndicator';

const MessageList = ({ messages, isThinking }) => {
    const bottomRef = useRef(null);

    // Auto-scroll to bottom whenever messages update or bot starts thinking
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, isThinking]);

    if (!messages || messages.length === 0 && !isThinking) {
        return <p className="text-muted text-center m-auto">Conversation is empty...</p>;
    }
    return (
        <ul className="list-unstyled p-0 m-0 w-100" role="log" aria-live="polite" aria-label="Chat message history" tabIndex="0">
            {messages.map((msg, index) => (
                <li key={index} className="mb-3"> 
                <MessageBubble 
                key={index}
                text={msg.text}
                sender={msg.sender} 
                timestamp={msg.timestamp}
                />
            </li>
            ))}
            {isThinking && (
                <li>
                    <TypingIndicator />
                </li>
            )}
            {/* Anchor element for smooth auto scroll. */}
            <li ref={bottomRef} style={{ listStyle: 'none' }} aria-hidden="true" />
        </ul>
    );
    
export default MessageList;