import ExportButton from './ExportButton';

const ChatHeader = ({messages}) => {
    return (
        <div className="bg-primary text-white p-3 rounded-top shadow-sm z-1 d-flex justify-content-between align-items-center">
        <h4 className="mb-0 fw-bold">Recipe Bot</h4>
        <ExportButton messages={messages} />
        </div>
    );
};

export default ChatHeader;