import ChatLayout from './components/ChatLayout';
import useChatConnection from './hooks/useChatConnection';
import 'bootstrap/dist/css/bootstrap.min.css'

function App () {
  const { messages, connectionStatus, error, sendMessage, canSend } = useChatConnection();

  return(
    <div className="bg-light min-vh-100 d-flex align-itmes-center py-4">
      <ChatLayout
        messages={messages}
        connectionStatus={connectionStatus}
        error={error}
        onSend={sendMessage}
        disabled={!canSend}
      />
    </div>
  );
}

export default App;
