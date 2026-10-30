import MessageBubble from './MessageBubble';

const MessageList = ({messages}) => {
    if (!messages || messages.lenght === 0) {
        return <p className="text-muted text-center m-auto">Conversation is empty...</p>;
    }
    return (
        <ul className="list-unstyled p-0 m-0 w-100" role="log" aria-live="polite">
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
        </ul>
    );
};

export default MessageList;