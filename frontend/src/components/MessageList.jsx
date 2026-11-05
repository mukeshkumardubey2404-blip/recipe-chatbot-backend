import { useEffect, useRef } from 'react';
import MessageBubble from './MessageBubble';

const MessageList = ({messages, isThinking }) => {
const bottomRef = useRef(null);

  // CHAT-05: Auto-scroll when messages update or bot starts thinking
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  if (!messages || messages.length === 0) {
    return <p className="text-muted text-center m-auto">Conversation is empty...</p>;
  }

  return (
    <div className="w-100" role="log" aria-live="polite">
      {messages.map((msg, index) => (
        <MessageBubble
          key={msg.id || index}
          text={msg.text}
          sender={msg.sender}
          timestamp={msg.timestamp}
        />
      ))}

      {/* CHAT-05: Bot thinking indicator */}
      {isThinking && (
        <div className="d-flex justify-content-start mb-3" aria-label="Bot is typing">
          <div className="p-3 rounded-4 bg-light border text-muted small">
            <span>Bot is thinking...</span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
};

export default MessageList;