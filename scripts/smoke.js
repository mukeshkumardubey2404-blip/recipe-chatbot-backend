// Checks a running server end to end: node scripts/smoke.js https://<app>.azurewebsites.net
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const wsUrl = `${base.replace(/^http/, 'ws')}/ws`;

function check(ok, label) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) process.exitCode = 1;
  return ok;
}

const health = await fetch(`${base}/health`).then((res) => res.json()).catch(() => null);
check(health?.status === 'ok', `GET /health -> ${JSON.stringify(health)}`);

const page = await fetch(base).then((res) => res.text()).catch(() => '');
check(page.includes('<title>Fourloop Recipe Chatbot</title>'), 'GET / serves the built frontend');

const events = await new Promise((resolve) => {
  const seen = [];
  const socket = new WebSocket(wsUrl);
  const done = () => { clearTimeout(timer); socket.close(); resolve(seen); };
  const timer = setTimeout(done, 30000);
  socket.onerror = done;
  socket.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    seen.push(event);
    const bots = seen.filter((e) => e.type === 'bot_message');
    if (bots.length === 1) socket.send(JSON.stringify({ type: 'user_message', payload: { text: 'Italian please' } }));
    if (bots.length === 2 || event.type === 'error') done();
  };
});

const bots = events.filter((e) => e.type === 'bot_message').map((e) => e.payload.text);
check(events[0]?.type === 'hello', `${wsUrl} says hello`);
check(bots.length > 0, `greeting: ${bots[0]?.slice(0, 60)}`);
check(bots.length > 1 && !bots[1].includes('not connected'), `AI reply: ${bots[1]?.slice(0, 60) ?? events.at(-1)?.payload?.code}`);
