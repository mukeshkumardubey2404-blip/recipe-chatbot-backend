const MessageBubble = ({text, sender, timestamp}) => {
    const isUser = sender === 'user';

    const formatTime = (timeString) => {
        if (!timeString) return '';
        const date = new Date(timeString);
        if (isNaN(date.getTime())) return '';
        return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'});
    };

    return (
        <div className={`d-flex mb-3 ${isUser ? 'justify-content-end' : 'justify-content-start'}`}>
            <div className={`p-3 rounded-4 ${isUser ? 'bg-primary text-white' : 'bg-light border'}`}
            style={{maxWidth: '75%'}}>
                {text}
            </div>
            <small className="text-muted px-1 mt-1" style={{ fontSize: '0.75rem' }}>
                {formatTime(timestamp)}
            </small>
        </div>
    );
};

export default MessageBubble;
