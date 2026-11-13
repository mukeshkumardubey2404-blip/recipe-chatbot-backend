import ExportButton from './ExportButton';

const ChatHeader = ({ messages, onReset, resetDisabled = false, isResetting = false }) => {
    return (
        <div className="bg-primary text-white p-3 rounded-top shadow-sm z-1 d-flex justify-content-between align-items-center">
        <h4 className="mb-0 fw-bold">Recipe Bot</h4>
        <div className="d-flex gap-2">
          <ExportButton messages={messages} />
          <button className="btn btn-light btn-sm" type="button" onClick={onReset} disabled={resetDisabled || typeof onReset !== 'function'}>
            {isResetting ? 'Resetting...' : 'Reset chat'}
          </button>
        </div>
        </div>
    );
};

export default ChatHeader;
