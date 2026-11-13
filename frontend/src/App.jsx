import ChatLayout from './components/ChatLayout';
import useChatConnection from './hooks/useChatConnection';
import 'bootstrap/dist/css/bootstrap.min.css'

function App () {
  const { messages, connectionStatus, error, sendMessage, restartChat, canSend, canReset, isResetting, isThinking } = useChatConnection();

  return(
    <div className="bg-light min-vh-100 d-flex align-items-center py-4">
      <ChatLayout
        messages={messages}
        connectionStatus={connectionStatus}
        error={error}
        onSend={sendMessage}
        onReset={restartChat}
        disabled={!canSend}
        resetDisabled={!canReset}
        isResetting={isResetting}
        isThinking={isThinking}
      />
    </div>
  );
}

export default App;
