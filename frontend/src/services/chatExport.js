export function downloadChat(messages) {
  const history = messages.map((msg) => ({
    sender: msg.sender,
    text: msg.text,
    timestamp: msg.timestamp,
  }));

  const file = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'chat-history.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}