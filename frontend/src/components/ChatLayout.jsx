import ChatHeader from './ChatHeader';
import MessageList from './MessageList';
import MessageComposer from './MessageComposer';
import ErrorNotice from './ErrorNotice';
import FallbackNotice from './FallbackNotice';

const ChatLayout = ({ messages, connectionStatus, error, onSend, disabled, isThinking, onRetry, onClarify, onRestart, showFallback }) => {
    return (
        <div className="container d-flex justify-content-center p-0 p-sm-3">
            <div className="chat-container">
                <div className="card shadow w-100 border-0 h-100">
                <ChatHeader />

                { /* Chat history area */}
                <div className="card-body bg-white d-flex flex-column overflow-auto">
                    <MessageList messages={messages} isThinking={isThinking} />
                </div>

                {/* Input area */}
                <div className="card-footer bg-white border-top p-3">
                    <p className="small text-muted mb-2" role="status">
                        Connection: {connectionStatus}
                    </p>
                    {error && <ErrorNotice error={error} onRetry={onRetry} />}
                    {showFallback && <FallbackNotice onClarify={onClarify} onRestart={onRestart} />}
                    <MessageComposer onSend={onSend} disabled={disabled} />
                </div>
                </div>
            </div>
        </div>
    );
};

export default ChatLayout;
