import React from 'react';

const FallbackNotice = ({
  message = "I didn't quite catch that. Could you clarify your request or start over?",
  onRestart,
  onClarify,
}) => {
  return (
    <div
      className="alert alert-warning my-2 rounded-3 shadow-sm"
      role="region"
      aria-label="Clarification notice"
    >
      <div className="d-flex align-items-center mb-2">
        <span className="badge bg-warning text-dark me-2">Needs Clarification</span>
        <span className="small">{message}</span>
      </div>
      <div className="d-flex gap-2 justify-content-end mt-2">
        {onClarify && (
          <button className="btn btn-sm btn-outline-dark" onClick={onClarify}>
            Clarify Prompt
          </button>
        )}
        {onRestart && (
          <button className="btn btn-sm btn-warning text-dark" onClick={onRestart}>
            Restart Conversation
          </button>
        )}
      </div>
    </div>
  );
};

export default FallbackNotice;