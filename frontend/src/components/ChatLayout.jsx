import ChatHeader from './ChatHeader';
import MessageList from './MessageList';

const ChatLayout = () => {
    const dummyMessages = [
        {text: "Hello! I need help setting up a study plan.", sender: "user"},
        {text: "Hi there! I'd be happy to help. What subjects are you focusing on this week?", sender: "bot"},
        {text: "Mostly math and computer science.", sender: "user"}
    ];
    return (
        <div className="container d-flex justify-content-center p-0 p-sm-3">
            <div className="chat-container">
                <div className="card shadow w-100 border-0 h-100">

                
                <ChatHeader />

                { /* Chat history area */}
                <div className="card-body bg-white d-flex flex-column overflow-auto">
                    <MessageList messages={dummyMessages} />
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