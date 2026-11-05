const MessageBubble = ({text, sender}) => {
    const isUser = sender === 'user';
    const formattedTime = timestamp
    ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

    return (
        <div className={`d-flex mb-3 ${isUser ? 'justify-content-end' : 'justify-content-start'}`}>
            <div className={`p-3 rounded-4 ${isUser ? 'bg-primary text-white' : 'bg-light border'}`}
            style={{maxWidth: '75%'}}>
                <div>{text}</div>
                {formattedTime && (
                    <div className={`small mt-1 text-end ${isUser ? 'text-white-50' : 'text-muted'}`} style={{ fontSize: '0.75rem' }}>
                        {formattedTime}
                        </div>
                )}
            </div>
        </div>
    );
};

export default MessageBubble;
