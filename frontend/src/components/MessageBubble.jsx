import RecipeSummary from './RecipeSummary';

const MessageBubble = ({text, sender, timestamp, recipe}) => {
    const isUser = sender === 'user';

    const formatTime = (timeString) => {
        if (!timeString) return '';
        const date = new Date(timeString);
        if (isNaN(date.getTime())) return '';
        return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'});
    };
    const formattedTime = formatTime(timestamp);

    return (
        <div className={`d-flex flex-column ${isUser ? 'align-items-end' : 'align-items-start'}`}>
            <small className="fw-semibold text-muted px-1 mb-1" style={{ fontSize: '0.75rem' }}>
                {isUser ? 'You' : 'Recipe Bot'}
            </small>
            <div className={`p-3 rounded-4 ${isUser ? 'bg-primary text-white' : 'bg-light border'}`}
            style={{maxWidth: '75%'}}>
                <div>{text}</div>
                {!isUser && recipe && <RecipeSummary recipe={recipe} />}
            </div>
            <small className="text-muted px-1 mt-1" style={{ fontSize: '0.75rem' }}>
                {formattedTime
                    ? <time dateTime={timestamp}>{formattedTime}</time>
                    : 'Time unavailable'}
            </small>
        </div>
    );
};

export default MessageBubble;
