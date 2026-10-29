import MessageBubble from './MessageBubble';

const MessageList = ({messages}) => {
    if (!messages || messages.lenght === 0) {
        return <p className="text-muted text-center m-auto">Conversation is empty...</p>;
    }
    return (
        <div className="w-100">
            {messages.map((msg, index) => (
                <MessageBubble 
                key={index}
                text={msg.text}
                sender={msg.sender} 
                timestamp={msg.timestamp}
                />
            ))}
        </div>
    );
};

export default MessageList;