import { downloadChat } from '../services/chatExport';

const ExportButton = ({ messages }) => {
  return (
    <button
      className="btn btn-light btn-sm"
      onClick={() => downloadChat(messages)}
      disabled={messages.length === 0}
    >
      Export chat
    </button>
  );
};

export default ExportButton;