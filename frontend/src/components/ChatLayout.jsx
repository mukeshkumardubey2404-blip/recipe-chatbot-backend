import ChatHeader from './ChatHeader';
import MessageList from './MessageList';

const ChatLayout = () => {
    const dummyMessages = [
        {text: "Hi! I'm your Recipe Assistant. What cuisine are you in the mood for today?", sender: "bot", timestamp: "2026-10-29T14:30:00Z"},
        {text: "I'd love to make some Asian food!", sender: "user", timestamp: "2026-10-29T14:30:45Z"},
        {text: "Great choice! Do you have any dietary preferences (vegan, vegetarian) or ingredients on hand?", sender: "bot", timestamp: "2026-10-29T14:31:10Z"}
    ];
    return (
        <div className="container d-flex justify-content-center p-0 p-sm-3">
            <div className="chat-container">
                <div className="card shadow w-100 border-0 h-100">

                
                <ChatHeader />

                { /* Chat history area */}
                <div className="card-body bg-white d-flex flex-column overflow-auto">
                    <MessageList messages={dummyMessages} isThinking={true} />
                </div>

                {/* Input area */}
                <div className="card-footer bg-white border-top p-3">
                    <div className="d-flex gap-2">
                    <input
                        type="text"
                        className="form-control rounded-pill px-4"
                        placeholder="Type message..."
                    />
                    <button className="btn btn-primary">Send</button>
                </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ChatLayout;