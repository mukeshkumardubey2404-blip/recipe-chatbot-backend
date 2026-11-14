import { useRef } from 'react';
import ChatHeader from './ChatHeader';
import MessageList from './MessageList';
import MessageComposer from './MessageComposer';
import ErrorNotice from './ErrorNotice';
import FallbackNotice from './FallbackNotice';

const ChatLayout = ({ messages, connectionStatus, error, errorType = 'generic', onSend, onReset, disabled, resetDisabled, isResetting = false, isThinking = false, onRetry, onClarify, onRestart, showFallback = false, fallbackMessage, fallbackKind = 'clarification' }) => {
    const composerRef = useRef(null);
    const canRetry = connectionStatus === 'disconnected' || connectionStatus === 'error';

    const clarify = () => {
        onClarify?.();
        composerRef.current?.focus();
    };

    return (
        <div className="container d-flex justify-content-center p-0 p-sm-3">
            <div className="chat-container">
                <div className="card shadow w-100 border-0 h-100">
                <ChatHeader messages={messages} onReset={onReset} resetDisabled={resetDisabled} isResetting={isResetting} />

                <div className="card-body bg-white d-flex flex-column overflow-auto">
                    <MessageList messages={messages} isThinking={isThinking} />
                </div>

                <div className="card-footer bg-white border-top p-3">
                    <p className="small text-muted mb-2" role="status">
                        Connection: {connectionStatus}
                    </p>
                    {error && (
                        <ErrorNotice
                            type={canRetry ? 'disconnected' : errorType}
                            message={error}
                            onRetry={canRetry ? onRetry : undefined}
                        />
                    )}
                    {showFallback && (
                        <FallbackNotice
                            message={fallbackMessage ?? undefined}
                            kind={fallbackKind}
                            onClarify={fallbackKind === 'clarification' ? clarify : undefined}
                            onRestart={fallbackKind === 'clarification' ? onRestart : undefined}
                        />
                    )}
                    <MessageComposer onSend={onSend} disabled={disabled} inputRef={composerRef} />
                </div>
                </div>
            </div>
        </div>
    );
};

export default ChatLayout;
