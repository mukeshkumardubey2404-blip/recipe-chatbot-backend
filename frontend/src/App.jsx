import ChatLayout from './components/ChatLayout';
import useChatConnection from './hooks/useChatConnection';
import 'bootstrap/dist/css/bootstrap.min.css'

function App () {
  const { messages, connectionStatus, error, sendMessage, canSend, isThinking, retryConnection, sendClarification, restartChat, isFallback } = useChatConnection();

  return(
    <div className="bg-light min-vh-100 d-flex align-itmes-center py-4">
      <ChatLayout
        messages={messages}
        connectionStatus={connectionStatus}
        error={error}
        onSend={sendMessage}
        disabled={!canSend}
        isThinking={isThinking ?? (connectionStatus === "connecting")}
        onRetry={retryConnection}
        onClarify={sendClarification}
        onRestart={restartChat}
        showFallback={isFallback}
      />
    </div>
  );
}

export default App;
