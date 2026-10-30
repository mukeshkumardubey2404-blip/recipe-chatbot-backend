const TypingIndicator = () => {
    return (
        <div className="d-flex flex-column align-items-start mb-3">
            <small className="fw-semibold text-muted px-1 mb-1" style={{ fontSize: '0.75rem' }}>
                Recipe Bot
            </small>
            <div className="bg-light border p-3 rounded-4 shadow-sm text-muted d-flex align-items-center gap-2">
                <span className="spinner-grow spinnder-grow-sm" role="status" aria-hidden="true"></span>
                <span style={{ fontSize: '0.9rem' }}>Thinking...</span>
            </div>
        </div>
    );
};

export default TypingIndicator;