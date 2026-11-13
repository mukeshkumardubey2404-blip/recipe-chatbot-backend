import ChatLayout from './components/ChatLayout';
import useChatConnection from './hooks/useChatConnection';
import 'bootstrap/dist/css/bootstrap.min.css'

function App () {
  const {
    messages, connectionStatus, error, errorType, sendMessage, canSend, isThinking,
    retryConnection, restartChat, clarifyPrompt, fallbackMessage, fallbackKind, showFallback,
  } = useChatConnection();

  return(
    <div className="bg-light min-vh-100 d-flex align-items-center py-4">
      <ChatLayout
        messages={messages}
        connectionStatus={connectionStatus}
        error={error}
        errorType={errorType}
        onSend={sendMessage}
        disabled={!canSend}
        isThinking={isThinking}
        onRetry={retryConnection}
        onClarify={clarifyPrompt}
        onRestart={restartChat}
        showFallback={showFallback}
        fallbackMessage={fallbackMessage}
        fallbackKind={fallbackKind}
      />
    </div>
  );
}

export default App;
