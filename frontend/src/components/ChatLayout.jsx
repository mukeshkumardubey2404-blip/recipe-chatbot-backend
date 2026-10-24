import ChatHeader from './ChatHeader';

const ChatLayout = () => {
    return (
        <div className="container d-flex justify-content-center">
            <div className="card shadow w-100 border-0" style={{ maxWidth: '800px', height: '80vh' }}>
                <ChatHeader />

                { /* Chat history area */}
                <div className="card-body bg-white d-flex flex-column overflow-auto">
                    <p className="text-muted text-center m-auto">Conversation is empty...</p>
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
    );
};

export default ChatLayout;