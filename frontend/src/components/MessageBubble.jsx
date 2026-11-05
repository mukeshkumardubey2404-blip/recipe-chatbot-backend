const MessageBubble = ({text, sender, timestamp}) => {
    const isUser = sender === 'user';

    const formatTime = (timeString) => {
        if (!timeString) return '';
        const date = new Date(timeString);
        if (isNaN(date.getTime())) return '';
        return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'});
    };
    const formattedTime = timestamp
    ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

    return (
        <div className={`d-flex flex-column ${isUser ? 'align-items-end' : 'align-items-start'}`}>
            <small className="fw-semibold text-muted px-1 mb-1" style={{ fontSize: '0.75rem' }}>
                {isUser ? 'You' : 'Recipe Bot'}
            </small>
            <div className={`p-3 rounded-4 ${isUser ? 'bg-primary text-white' : 'bg-light border'}`}
            style={{maxWidth: '75%'}}>
                <div>{text}</div>
                {formattedTime && (
                    <div className={`small mt-1 text-end ${isUser ? 'text-white-50' : 'text-muted'}`} style={{ fontSize: '0.75rem' }}>
                        {formattedTime}
                        </div>
                )}
            </div>
            <small className="text-muted px-1 mt-1" style={{ fontSize: '0.75rem' }}>
                {formatTime(timestamp)}
            </small>
        </div>
    );
};

export default MessageBubble;
