import React from 'react';

const ErrorNotice = ({ type = 'provider', title, message, onRetry }) => {
  const getLabel = () => {
    switch (type) {
      case 'disconnected':
        return 'Disconnected';
      case 'timeout':
        return 'Timeout Error';
      case 'provider':
        return 'Provider Error';
      default:
        return 'Error';
    }
  };

  return (
    <div
      className="alert alert-danger d-flex align-items-center justify-content-between my-2 rounded-3 shadow-sm"
      role="alert"
    >
      <div className="d-flex align-items-center gap-2">
        <span className="badge bg-danger">{getLabel()}</span>
        <span className="small mb-0">
          {message || (title ? `${title}: Something went wrong.` : 'An error occurred. Please try again.')}
        </span>
      </div>
      {onRetry && (
        <button className="btn btn-sm btn-outline-danger ms-3" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
};

export default ErrorNotice;