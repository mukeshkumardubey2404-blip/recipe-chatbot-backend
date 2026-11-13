import ChatHeader from './ChatHeader';
import MessageList from './MessageList';
import MessageComposer from './MessageComposer';

const ChatLayout = ({ messages, connectionStatus, error, onSend, onReset, disabled, resetDisabled, isResetting = false, isThinking = false }) => {
    return (
        <div className="container d-flex justify-content-center p-0 p-sm-3">
            <div className="chat-container">
                <div className="card shadow w-100 border-0 h-100">
                <ChatHeader messages={messages} onReset={onReset} resetDisabled={resetDisabled} isResetting={isResetting} />

                {}
                <div className="card-body bg-white d-flex flex-column overflow-auto">
                    <MessageList messages={messages} isThinking={isThinking} />
                </div>

                {}
                <div className="card-footer bg-white border-top p-3">
                    <p className="small text-muted mb-2" role="status">
                        Connection: {connectionStatus}
                    </p>
                    {error && (<p className="small text-danger mb-2" role="alert">{error}</p>)}
                    <MessageComposer onSend={onSend} disabled={disabled} />
                </div>
                </div>
            </div>
        </div>
    );
};

export default ChatLayout;
