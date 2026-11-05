import ChatHeader from './ChatHeader';
import MessageList from './MessageList';
import MessageComposer from './MessageComposer';

const ChatLayout = () => {
    const dummyMessages = [
        {text: "Hi! I'm your Recipe Assistant. What cuisine are you in the mood for today?", sender: "bot", timestamp: "2026-10-29T14:30:00Z"},
        {text: "I'd love to make some Asian food!", sender: "user", timestamp: "2026-10-29T14:30:45Z"},
        {text: "Great choice! Do you have any dietary preferences (vegan, vegetarian) or ingredients on hand?", sender: "bot", timestamp: "2026-10-29T14:31:10Z"}
    ];
const ChatLayout = ({ messages, connectionStatus, error, onSend, disabled, isThinking }) => {
    return (
        <div className="container d-flex justify-content-center p-0 p-sm-3">
            <div className="chat-container">
                <div className="card shadow w-100 border-0 h-100">
                <ChatHeader />

                { /* Chat history area */}
                <div className="card-body bg-white d-flex flex-column overflow-auto">
                    <MessageList messages={dummyMessages} isThinking={true} />
                    <MessageList messages={messages} isThinking={isThinking} />
                </div>

                {/* Input area */}
                <div className="card-footer bg-white border-top p-3">
                    <p className="small text-muted mb-2" role="status">
                        Connection: {connectionStatus}
                    </p>
                    {error && <p className="small text-danger mb-2" role="alert">{error}</p>}
                    <MessageComposer onSend={onSend} disabled={disabled} />
                </div>
                </div>
            </div>
        </div>
    );
};

export default ChatLayout;